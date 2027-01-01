import type { NextFunction, Request, Response } from 'express';
import {
  extractBearerFromRequest,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseTokenVerifier.ts';
import type {
  DeveloperRole,
  TempDeveloperAccessEvaluation,
} from '../shared/tempDeveloperTypes.ts';

/**
 * STRICT SERVER-SIDE ROLE ALLOWLISTS
 * - SUPER_ADMIN: Owner account ONLY (`subrahmanyag2000@gmail.com`). Full access.
 * - TEMPORARY_DEVELOPER: Dedicated staging-only account (`rimpacsumsp@gmail.com`).
 *   NEVER permitted on Super Admin routes, settings, delete, publish, approval, or user management.
 * Every other account is strictly learner-only regardless of client-supplied fields.
 */
export const SUPER_ADMIN_EMAIL = 'subrahmanyag2000@gmail.com' as const;
export const AUTHORIZED_DEVELOPER_EMAIL = SUPER_ADMIN_EMAIL;
export const TEMPORARY_DEVELOPER_EMAIL = 'rimpacsumsp@gmail.com' as const;

const SUPER_ADMIN_ALLOWLIST: ReadonlySet<string> = new Set([SUPER_ADMIN_EMAIL]);
const TEMPORARY_DEVELOPER_ALLOWLIST: ReadonlySet<string> = new Set([TEMPORARY_DEVELOPER_EMAIL]);

export interface AuthorizedDeveloperIdentity {
  uid: string;
  email: string;
  signInProvider: 'google.com' | 'password';
  role: DeveloperRole;
}

export interface DeveloperAuthorizedRequest extends Request {
  authorizedDeveloper?: AuthorizedDeveloperIdentity;
  devSession?: {
    username: string;
    uid: string;
    email: string;
    role: DeveloperRole;
    tokenVersion: number;
    expiresAtMs: number;
  };
}

export interface ForbiddenAttemptContext {
  actorEmail: string;
  actorUid: string;
  actorRole: DeveloperRole | 'LEARNER' | 'ANONYMOUS';
  endpoint: string;
  method: string;
  code: string;
  reason: string;
}

function isAllowedOwnerProvider(provider: string | undefined): provider is 'google.com' | 'password' {
  return provider === 'google.com' || provider === 'password';
}

/**
 * Strict Super Admin evaluator (backwards-compatible name used by existing tests & routes).
 * ONLY `subrahmanyag2000@gmail.com` with verified Google or Email/Password sign-in passes.
 * `rimpacsumsp@gmail.com` is explicitly rejected with 403.
 */
export function evaluateDeveloperAuthorization(
  verifiedUser: VerifiedFirebaseUser | null,
):
  | { authorized: true; developer: AuthorizedDeveloperIdentity }
  | { authorized: false; status: 401 | 403; code: string; error: string; detectedRole: DeveloperRole | 'LEARNER' | 'ANONYMOUS' } {
  if (!verifiedUser || !verifiedUser.uid) {
    return {
      authorized: false,
      status: 401,
      code: 'DEVELOPER_UNAUTHENTICATED',
      error: 'Verified owner sign-in is required.',
      detectedRole: 'ANONYMOUS',
    };
  }

  const normalizedEmail = (verifiedUser.email || '').trim().toLowerCase();

  if (!isAllowedOwnerProvider(verifiedUser.signInProvider)) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. Only verified Google or Email/Password sign-in for the authorized owner account is permitted.',
      detectedRole: 'LEARNER',
    };
  }

  if (!verifiedUser.emailVerified) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. Verified email address is required.',
      detectedRole: 'LEARNER',
    };
  }

  if (TEMPORARY_DEVELOPER_ALLOWLIST.has(normalizedEmail)) {
    return {
      authorized: false,
      status: 403,
      code: 'TEMPORARY_DEVELOPER_PROHIBITED',
      error: 'Access denied. Temporary Developer accounts cannot access owner settings, delete assets, approve submissions, or publish to production.',
      detectedRole: 'TEMPORARY_DEVELOPER',
    };
  }

  if (!SUPER_ADMIN_ALLOWLIST.has(normalizedEmail)) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. This account has learner-only permissions.',
      detectedRole: 'LEARNER',
    };
  }

  return {
    authorized: true,
    developer: {
      uid: verifiedUser.uid,
      email: normalizedEmail,
      signInProvider: verifiedUser.signInProvider,
      role: 'SUPER_ADMIN',
    },
  };
}

/**
 * Evaluates verified Firebase identity across both SUPER_ADMIN and TEMPORARY_DEVELOPER roles.
 * SUPER_ADMIN (`subrahmanyag2000@gmail.com`) permits verified `google.com` or `password` sign-in.
 * TEMPORARY_DEVELOPER (`rimpacsumsp@gmail.com`) strictly requires verified `google.com` sign-in.
 * Never trusts client-supplied role or email fields — uses cryptographically verified Firebase token only.
 */
export function evaluateRoleAuthorization(
  verifiedUser: VerifiedFirebaseUser | null,
  getTempPolicyEval?: () => TempDeveloperAccessEvaluation,
):
  | {
      authorized: true;
      developer: AuthorizedDeveloperIdentity;
      tempAccessEvaluation?: TempDeveloperAccessEvaluation;
    }
  | {
      authorized: false;
      status: 401 | 403;
      code: string;
      error: string;
      detectedRole: DeveloperRole | 'LEARNER' | 'ANONYMOUS';
    } {
  if (!verifiedUser || !verifiedUser.uid) {
    return {
      authorized: false,
      status: 401,
      code: 'DEVELOPER_UNAUTHENTICATED',
      error: 'Verified sign-in is required.',
      detectedRole: 'ANONYMOUS',
    };
  }

  const normalizedEmail = (verifiedUser.email || '').trim().toLowerCase();

  if (!verifiedUser.emailVerified) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. Verified email address is required.',
      detectedRole: 'LEARNER',
    };
  }

  if (SUPER_ADMIN_ALLOWLIST.has(normalizedEmail)) {
    if (!isAllowedOwnerProvider(verifiedUser.signInProvider)) {
      return {
        authorized: false,
        status: 403,
        code: 'DEVELOPER_FORBIDDEN',
        error: 'Access denied. Only verified Google or Email/Password sign-in is permitted for the owner account.',
        detectedRole: 'LEARNER',
      };
    }

    return {
      authorized: true,
      developer: {
        uid: verifiedUser.uid,
        email: normalizedEmail,
        signInProvider: verifiedUser.signInProvider,
        role: 'SUPER_ADMIN',
      },
    };
  }

  if (TEMPORARY_DEVELOPER_ALLOWLIST.has(normalizedEmail)) {
    if (verifiedUser.signInProvider !== 'google.com') {
      return {
        authorized: false,
        status: 403,
        code: 'DEVELOPER_FORBIDDEN',
        error: 'Access denied. Only verified Google Sign-In is permitted for Temporary Developer access.',
        detectedRole: 'LEARNER',
      };
    }

    const tempAccessEvaluation = getTempPolicyEval ? getTempPolicyEval() : undefined;
    return {
      authorized: true,
      developer: {
        uid: verifiedUser.uid,
        email: normalizedEmail,
        signInProvider: 'google.com',
        role: 'TEMPORARY_DEVELOPER',
      },
      tempAccessEvaluation,
    };
  }

  return {
    authorized: false,
    status: 403,
    code: 'DEVELOPER_FORBIDDEN',
    error: 'Access denied. This account has learner-only permissions.',
    detectedRole: 'LEARNER',
  };
}

/**
 * Super Admin ONLY middleware (used on ALL existing /api/dev/*, /api/admin/*, and /api/dev-staging/admin/* routes).
 * Strictly blocks TEMPORARY_DEVELOPER and logs every blocked attempt via onForbiddenAttempt.
 */
export function createRequireAuthorizedDeveloper(options: {
  rootDir: string;
  verifyToken?: (token: string, rootDir: string) => Promise<VerifiedFirebaseUser | null>;
  onForbiddenAttempt?: (ctx: ForbiddenAttemptContext) => void;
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
        error: 'Could not verify authentication token.',
        code: 'DEVELOPER_TOKEN_INVALID',
      });
      return;
    }

    const decision = evaluateDeveloperAuthorization(verifiedUser);
    if (!decision.authorized) {
      if (options.onForbiddenAttempt && verifiedUser) {
        options.onForbiddenAttempt({
          actorEmail: (verifiedUser.email || 'unknown').trim().toLowerCase(),
          actorUid: verifiedUser.uid || 'unknown',
          actorRole: decision.detectedRole,
          endpoint: req.originalUrl || req.path,
          method: req.method,
          code: decision.code,
          reason: decision.error,
        });
      }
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
      role: 'SUPER_ADMIN',
      tokenVersion: 1,
      expiresAtMs: Date.now() + 3600_000,
    };
    next();
  };
}

/**
 * Middleware allowing EITHER SUPER_ADMIN (verified Google or Email/Password) or TEMPORARY_DEVELOPER (verified Google Sign-In).
 * - If `requireActiveTempPolicy: true`, TEMPORARY_DEVELOPER mutations/uploads/submissions are
 *   immediately blocked with 403 whenever revoked, disabled, or expired (while SUPER_ADMIN is unaffected).
 * - If `tempDeveloperOnly: true`, restricts route specifically to TEMPORARY_DEVELOPER mutations.
 */
export function createRequireStagingRole(options: {
  rootDir: string;
  getTempPolicyEval: () => TempDeveloperAccessEvaluation;
  requireActiveTempPolicy: boolean;
  verifyToken?: (token: string, rootDir: string) => Promise<VerifiedFirebaseUser | null>;
  onForbiddenAttempt?: (ctx: ForbiddenAttemptContext) => void;
}) {
  const verifier = options.verifyToken ?? verifyFirebaseIdToken;

  return async function requireStagingRole(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');

    const bearer = extractBearerFromRequest(req);
    if (!bearer) {
      res.status(401).json({
        error: 'Verified developer sign-in is required.',
        code: 'DEVELOPER_UNAUTHENTICATED',
      });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser | null = null;
    try {
      verifiedUser = await verifier(bearer, options.rootDir);
    } catch {
      res.status(401).json({
        error: 'Could not verify authentication token.',
        code: 'DEVELOPER_TOKEN_INVALID',
      });
      return;
    }

    const decision = evaluateRoleAuthorization(verifiedUser, options.getTempPolicyEval);
    if (!decision.authorized) {
      if (options.onForbiddenAttempt && verifiedUser) {
        options.onForbiddenAttempt({
          actorEmail: (verifiedUser.email || 'unknown').trim().toLowerCase(),
          actorUid: verifiedUser.uid || 'unknown',
          actorRole: decision.detectedRole,
          endpoint: req.originalUrl || req.path,
          method: req.method,
          code: decision.code,
          reason: decision.error,
        });
      }
      res.status(decision.status).json({
        error: decision.error,
        code: decision.code,
      });
      return;
    }

    if (
      decision.developer.role === 'TEMPORARY_DEVELOPER' &&
      options.requireActiveTempPolicy &&
      decision.tempAccessEvaluation &&
      !decision.tempAccessEvaluation.isActive
    ) {
      const reason = decision.tempAccessEvaluation.reason;
      const errorMessage =
        reason === 'revoked'
          ? 'Temporary Developer access has been revoked by the owner. Previously submitted work remains preserved for owner review.'
          : reason === 'expired'
            ? 'Temporary Developer access has expired. Contact the owner if an extension is needed.'
            : 'Temporary Developer access is currently paused by the owner.';

      if (options.onForbiddenAttempt) {
        options.onForbiddenAttempt({
          actorEmail: decision.developer.email,
          actorUid: decision.developer.uid,
          actorRole: 'TEMPORARY_DEVELOPER',
          endpoint: req.originalUrl || req.path,
          method: req.method,
          code: `TEMP_ACCESS_${reason.toUpperCase()}`,
          reason: errorMessage,
        });
      }

      res.status(403).json({
        error: errorMessage,
        code: `TEMP_ACCESS_${reason.toUpperCase()}`,
      });
      return;
    }

    const authReq = req as DeveloperAuthorizedRequest;
    authReq.authorizedDeveloper = decision.developer;
    authReq.devSession = {
      username: decision.developer.email,
      uid: decision.developer.uid,
      email: decision.developer.email,
      role: decision.developer.role,
      tokenVersion: 1,
      expiresAtMs: Date.now() + 3600_000,
    };
    next();
  };
}
