import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  createRequireStagingRole,
  type DeveloperAuthorizedRequest,
  type ForbiddenAttemptContext,
} from './developerAccessControl.ts';
import type { TempDeveloperStore } from './tempDeveloperStore.ts';
import type { VersionActor, VersionControlStore } from './versionControlStore.ts';
import type { ReleaseStage } from '../shared/versionControlTypes.ts';

export interface VersionControlRoutesDeps {
  rootDir: string;
  versionStore: VersionControlStore;
  tempDevStore: TempDeveloperStore;
  requireSuperAdmin: (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
  onAfterRestore?: () => void;
}

const VALID_STAGES: ReadonlySet<string> = new Set([
  'development',
  'testing',
  'approved',
  'published',
]);

function actorFromRequest(req: Request): VersionActor {
  const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper;
  if (dev) {
    return {
      email: dev.email,
      uid: dev.uid,
      role: dev.role,
    };
  }
  return { email: 'unknown', uid: 'unknown', role: 'ANONYMOUS' };
}

export function registerVersionControlRoutes(
  app: Express,
  deps: VersionControlRoutesDeps,
): void {
  const { rootDir, versionStore, tempDevStore, requireSuperAdmin, onAfterRestore } = deps;

  const logBlockedAttempt = (ctx: ForbiddenAttemptContext) => {
    versionStore.recordAudit({
      actor: {
        email: ctx.actorEmail,
        uid: ctx.actorUid,
        role: ctx.actorRole,
      },
      action: 'unauthorized_action_blocked',
      allowed: false,
      summary: `Blocked ${ctx.method} ${ctx.endpoint} (${ctx.code})`,
      details: ctx.reason,
    });
  };

  // Verified SUPER_ADMIN or TEMPORARY_DEVELOPER may view read-only version overview & comparisons.
  // ALL mutations (backup, promote, approve, publish, rollback, delete) strictly require SUPER_ADMIN.
  const requireVersionViewer = createRequireStagingRole({
    rootDir,
    getTempPolicyEval: () => tempDevStore.evaluateTempAccess(),
    requireActiveTempPolicy: true,
    onForbiddenAttempt: logBlockedAttempt,
  });

  app.get('/api/dev/versions', requireVersionViewer, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = actorFromRequest(req);
    const role = actor.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'TEMPORARY_DEVELOPER';
    res.json(versionStore.getOverview(role));
  });

  app.get('/api/dev/versions/compare', requireVersionViewer, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fromId = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const toId = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    if (!fromId || !toId) {
      res.status(400).json({ error: 'Both "from" and "to" version IDs are required.' });
      return;
    }
    const result = versionStore.compareVersions(fromId, toId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.diff);
  });

  app.get('/api/dev/versions/audit', requireSuperAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.floor(rawLimit)) : 200;
    res.json({ items: versionStore.listAudit(limit) });
  });

  app.post(
    '/api/dev/versions/backup',
    requireSuperAdmin,
    express.json({ limit: '128kb' }),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const actor = actorFromRequest(req);
      const version = typeof req.body?.version === 'string' ? req.body.version : '';
      const rawStage = typeof req.body?.stage === 'string' ? req.body.stage : 'development';
      // New backups/releases can only start in development or testing (never directly published)
      const stage: ReleaseStage =
        rawStage === 'testing' ? 'testing' : 'development';
      const title = typeof req.body?.title === 'string' ? req.body.title : '';
      const summary = typeof req.body?.summary === 'string' ? req.body.summary : '';
      const changes = Array.isArray(req.body?.changes)
        ? req.body.changes.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const fixes = Array.isArray(req.body?.fixes)
        ? req.body.fixes.filter((x: unknown): x is string => typeof x === 'string')
        : [];

      const result = versionStore.createBackupRelease({
        version,
        stage,
        title,
        summary,
        changes,
        fixes,
        actor,
        isAutoBackup: false,
        commitGit: Boolean(req.body?.commitGit),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ ok: true, record: result.record });
    },
  );

  app.post(
    '/api/dev/versions/:versionId/promote',
    requireSuperAdmin,
    express.json({ limit: '64kb' }),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const versionId = String(req.params.versionId || '').trim();
      const targetStage = typeof req.body?.targetStage === 'string' ? req.body.targetStage.trim() : '';
      if (!VALID_STAGES.has(targetStage)) {
        res.status(400).json({ error: 'Invalid target release stage.' });
        return;
      }
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
      const result = versionStore.promoteVersion(
        versionId,
        targetStage as ReleaseStage,
        actorFromRequest(req),
        note,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, record: result.record });
    },
  );

  app.get('/api/dev/versions/:versionId/rollback-preview', requireSuperAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const versionId = String(req.params.versionId || '').trim();
    const result = versionStore.previewRollback(versionId, actorFromRequest(req));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.preview);
  });

  app.post(
    '/api/dev/versions/:versionId/rollback',
    requireSuperAdmin,
    express.json({ limit: '32kb' }),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const versionId = String(req.params.versionId || '').trim();
      if (req.body?.confirm !== true) {
        res.status(400).json({ error: 'Explicit rollback confirmation is required.' });
        return;
      }
      const result = versionStore.executeRollback(
        versionId,
        actorFromRequest(req),
        onAfterRestore,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result);
    },
  );

  app.delete('/api/dev/versions/:versionId', requireSuperAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const versionId = String(req.params.versionId || '').trim();
    const result = versionStore.deleteVersion(versionId, actorFromRequest(req));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, deletedId: result.deletedId });
  });
}
