import 'dotenv/config';
import compression from 'compression';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenConfig(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let cliPort: number | null = null;
  let cliHost: string | null = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
    } else if (arg === '--host' && args[i + 1]) {
      cliHost = args[i + 1];
      i += 1;
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length);
    }
  }

  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const isAiStudioManagedService =
    typeof process.env.K_SERVICE === 'string' && /^ais-(dev|pre)-/i.test(process.env.K_SERVICE);

  let resolvedEnvPort: number | null = null;
  if (Number.isInteger(defaultAppPort) && defaultAppPort > 0) {
    // AI Studio containers run nginx on PORT=8080 and proxy traffic to DEFAULT_APP_PORT=3000.
    resolvedEnvPort = defaultAppPort;
  } else if (
    Number.isInteger(envPort) &&
    envPort > 0 &&
    envPort !== nginxPort &&
    !(isAiStudioManagedService && envPort === 8080)
  ) {
    resolvedEnvPort = envPort;
  }

  return {
    port: cliPort ?? resolvedEnvPort ?? 3000,
    host: cliHost || '0.0.0.0',
  };
}

const { port: PORT, host: HOST } = resolveListenConfig();
const DIST_DIR = path.resolve(__dirname, 'dist');
const HAS_DIST_BUILD = fs.existsSync(path.join(DIST_DIR, 'index.html'));
const IS_RUNNING_DEV_CLI =
  process.env.npm_lifecycle_event === 'dev' ||
  process.env.NODE_ENV === 'development' ||
  process.execArgv.some((arg) => /tsx/i.test(arg)) ||
  process.argv.some((arg) => /tsx/i.test(arg));

// Serve prebuilt dist/ in production OR whenever launched via `npm start` / plain `node server.ts`,
// ONLY when dist/index.html actually exists (otherwise gracefully fall back to Vite middleware).
const IS_PROD =
  HAS_DIST_BUILD &&
  (process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    !IS_RUNNING_DEV_CLI);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Compress text/JS/CSS/JSON/SVG/manifest payloads (>= 1 KB); skip Range & binary media
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers.range) return false;
        const contentType = String(res.getHeader('Content-Type') ?? '').toLowerCase();
        if (
          contentType.startsWith('audio/') ||
          contentType.startsWith('video/') ||
          contentType.startsWith('image/png') ||
          contentType.startsWith('image/jpeg') ||
          contentType.startsWith('image/webp')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );

  let backendReady = false;
  let closeViteFn: (() => Promise<void>) | null = null;

  app.get('/healthz', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      ready: backendReady,
      mode: IS_PROD ? 'production' : 'development',
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Sub-application mounted asynchronously right after port binding so port 3000 opens in <500ms
  // even on cold containers (preventing dev-server & shared-app startup probe timeouts).
  const backendApp = express();
  backendApp.set('trust proxy', 1);

  let bootstrapPromise: Promise<void> | null = null;
  const ensureBootstrapStarted = (): Promise<void> => {
    if (bootstrapPromise) return bootstrapPromise;
    bootstrapPromise = (async () => {
      const { mountShabdaFunBackend } = await import('./server/appBootstrap.ts');
      const handle = await mountShabdaFunBackend(backendApp, {
        isProd: IS_PROD,
        distDir: DIST_DIR,
      });
      closeViteFn = handle.closeVite;
      backendReady = true;
      handle.scheduleBackgroundStartupHooks();
    })();
    bootstrapPromise.catch((err) => {
      console.error('[ShabdaFun] Backend bootstrap error:', err);
      bootstrapPromise = null;
    });
    return bootstrapPromise;
  };

  app.use(async (req, res, next) => {
    try {
      if (!backendReady) {
        await ensureBootstrapStarted();
      }
      backendApp(req, res, next);
    } catch (err) {
      console.error('[ShabdaFun] Request failed while initializing backend:', err);
      res.status(503).send('ShabdaFun is still warming up. Please refresh in a moment.');
    }
  });

  let activePort = PORT;
  let retriedFallbackPort = false;

  const onServerListening = () => {
    console.log(
      `ShabdaFun server listening on http://${HOST}:${activePort} (${IS_PROD ? 'production' : 'development'})`,
    );
    // Give immediate startup health probes a brief 150ms window to get <5ms 200 OK before synchronous store load
    setTimeout(() => {
      void ensureBootstrapStarted();
    }, 150).unref();
  };

  const httpServer = app.listen(activePort, HOST, onServerListening);

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err?.code === 'EADDRINUSE' && activePort !== 3000 && !retriedFallbackPort) {
      retriedFallbackPort = true;
      console.warn(
        `[ShabdaFun] Port ${activePort} is already in use (likely reverse proxy); retrying on http://${HOST}:3000`,
      );
      activePort = 3000;
      httpServer.listen(activePort, HOST, onServerListening);
      return;
    }
    console.error('ShabdaFun HTTP server error:', err);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down ShabdaFun server...`);
    httpServer.close(() => {
      const closeVite = closeViteFn ? closeViteFn() : Promise.resolve();
      closeVite.finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 2500).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('[ShabdaFun] Unhandled promise rejection:', reason);
  });
  process.on('uncaughtException', (err: NodeJS.ErrnoException) => {
    if (
      err?.code === 'EPIPE' ||
      err?.code === 'ECONNRESET' ||
      err?.code === 'ERR_STREAM_PREMATURE_CLOSE'
    ) {
      return;
    }
    console.error('[ShabdaFun] Uncaught exception:', err);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShabdaFun server:', err);
  process.exit(1);
});
