import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const TEST_PORT = 3456;

interface HttpTestResult {
  status: number;
  headers: http.IncomingHttpHeaders;
  rawBytes: Buffer;
  decodedText: string;
}

function httpGet(
  urlPath: string,
  extraHeaders: Record<string, string> = {},
): Promise<HttpTestResult> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: urlPath,
        method: 'GET',
        headers: {
          'Accept-Encoding': 'gzip, deflate',
          ...extraHeaders,
        },
        timeout: 10_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const rawBytes = Buffer.concat(chunks);
          let decoded = rawBytes;
          if (res.headers['content-encoding'] === 'gzip') {
            decoded = zlib.gunzipSync(rawBytes);
          } else if (res.headers['content-encoding'] === 'deflate') {
            decoded = zlib.inflateSync(rawBytes);
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            rawBytes,
            decodedText: decoded.toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout requesting ${urlPath}`));
    });
    req.end();
  });
}

async function waitForServerReady(timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await httpGet('/api/health');
      if (res.status === 200) return;
    } catch {
      // Retry until listening
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Production test server did not become ready in time.');
}

async function main() {
  // 1. Static production artifact verification
  assert.ok(fs.existsSync(DIST), 'dist/ directory must exist (run npm run build first)');

  const indexHtmlPath = path.join(DIST, 'index.html');
  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  assert.ok(indexHtml.includes('id="sf-boot-splash"'), 'index.html must include instant boot splash');
  assert.ok(indexHtml.includes('id="sf-boot-retry"'), 'index.html must include boot retry button');
  assert.ok(
    indexHtml.includes('manifest.webmanifest'),
    'index.html must link manifest.webmanifest',
  );

  // Check manifest.webmanifest Android Chrome installability requirements
  const manifestPath = path.join(DIST, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'dist/manifest.webmanifest must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
  };
  assert.equal(manifest.id, '/');
  assert.equal(manifest.name, 'ShabdaFun');
  assert.ok(manifest.short_name.length <= 12, 'short_name must be <= 12 chars');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.theme_color, 'theme_color must be set');
  assert.ok(manifest.background_color, 'background_color must be set');

  const has192Any = manifest.icons.some(
    (i) => i.sizes === '192x192' && i.type === 'image/png' && (!i.purpose || i.purpose.includes('any')),
  );
  const has512Any = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.type === 'image/png' && (!i.purpose || i.purpose.includes('any')),
  );
  const has512Maskable = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose?.includes('maskable'),
  );
  assert.ok(has192Any, 'manifest must include 192x192 PNG icon (purpose: any)');
  assert.ok(has512Any, 'manifest must include 512x512 PNG icon (purpose: any)');
  assert.ok(has512Maskable, 'manifest must include 512x512 PNG maskable icon');

  for (const icon of manifest.icons) {
    const iconFile = path.join(DIST, icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(iconFile), `manifest icon must exist on disk: ${icon.src}`);
  }

  // Check Service Worker precache cleanliness (no duplicates, no 1.85MB aistudio PNG bloat, no manifest CacheFirst)
  const swPath = path.join(DIST, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'dist/sw.js must exist');
  const swSource = fs.readFileSync(swPath, 'utf8');
  const precacheMatch = swSource.match(/precacheAndRoute\(\[([\s\S]*?)\]/);
  assert.ok(precacheMatch, 'sw.js must contain precacheAndRoute list');
  const precacheUrls = Array.from(precacheMatch[1].matchAll(/"?url"?\s*:\s*"([^"]+)"/g)).map(
    (m) => m[1],
  );
  assert.ok(
    precacheUrls.length >= 20,
    `Expected >= 20 precache entries in dist/sw.js, found ${precacheUrls.length}`,
  );
  const uniqueUrls = new Set(precacheUrls);
  assert.equal(
    precacheUrls.length,
    uniqueUrls.size,
    `sw.js precache must have ZERO duplicate entries (found ${precacheUrls.length} vs ${uniqueUrls.size} unique)`,
  );
  assert.ok(
    !precacheUrls.some((u) => u.includes('assets/aistudio/') || u.includes('vocab-animations/')),
    'sw.js must NOT precache multi-MB assets/aistudio/* or vocab-animations/*',
  );

  // Check JS code-splitting worked and main entry bundle is dramatically smaller than original 3.05 MB
  const assetsDir = path.join(DIST, 'assets');
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length >= 10, `Expected >= 10 code-split JS chunks, found ${jsFiles.length}`);
  const entryScriptMatch = indexHtml.match(/src="\/assets\/([^"]+\.js)"/);
  assert.ok(entryScriptMatch, 'index.html must reference built entry script');
  const entryJsFile = entryScriptMatch[1];
  const entryJsSizeKb = fs.statSync(path.join(assetsDir, entryJsFile)).size / 1024;
  assert.ok(
    entryJsSizeKb < 950,
    `Initial entry JS chunk (${entryJsFile}) should be < 950 KB raw, got ${entryJsSizeKb.toFixed(1)} KB`,
  );

  // Check unused bear JPG was removed
  assert.ok(
    !fs.existsSync(path.join(DIST, 'src/assets/images/dancing_update_bear_1797312170444.jpg')),
    'Unused 529KB dancing_update_bear JPG must not exist in dist/',
  );

  // Check no localhost hardcoded URLs inside ShabdaFun first-party app JS bundles
  for (const file of jsFiles) {
    if (file.startsWith('vendor-')) continue;
    const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
    assert.ok(
      !/https?:\/\/localhost(?::\d+)?/i.test(content) && !/https?:\/\/127\.0\.0\.1(?::\d+)?/i.test(content),
      `Production app JS chunk ${file} must not contain hardcoded localhost URLs`,
    );
  }

  // 2. Live production server verification (NODE_ENV=production node server.ts)
  const serverProc = spawn(process.execPath, ['server.ts', '--port', String(TEST_PORT), '--host', '127.0.0.1'], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(TEST_PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServerReady();

    // GET / returns 200 HTML with gzip compression
    const homeRes = await httpGet('/', { Accept: 'text/html' });
    assert.equal(homeRes.status, 200);
    assert.ok(String(homeRes.headers['content-type']).includes('text/html'));
    assert.equal(homeRes.headers['content-encoding'], 'gzip', 'GET / should be gzip compressed');
    assert.ok(String(homeRes.headers['cache-control']).includes('no-cache'));

    // GET /manifest.webmanifest & /manifest.json
    for (const mPath of ['/manifest.webmanifest', '/manifest.json']) {
      const mRes = await httpGet(mPath);
      assert.equal(mRes.status, 200, `${mPath} should return 200`);
      assert.ok(
        String(mRes.headers['content-type']).includes('application/manifest+json'),
        `${mPath} must return application/manifest+json`,
      );
      const parsed = JSON.parse(mRes.decodedText);
      assert.equal(parsed.name, 'ShabdaFun');
    }

    // GET /sw.js
    const swRes = await httpGet('/sw.js');
    assert.equal(swRes.status, 200);
    assert.ok(String(swRes.headers['content-type']).includes('javascript'));
    assert.equal(swRes.headers['service-worker-allowed'], '/');
    assert.ok(String(swRes.headers['cache-control']).includes('no-cache'));

    // Icons
    for (const iconPath of [
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/apple-touch-icon.png',
    ]) {
      const iRes = await httpGet(iconPath);
      assert.equal(iRes.status, 200, `${iconPath} should return 200`);
      assert.ok(String(iRes.headers['content-type']).includes('image/png'));
    }

    // Built entry JS chunk: 200, JS MIME, gzip compressed, immutable cache
    const jsRes = await httpGet(`/assets/${entryJsFile}`);
    assert.equal(jsRes.status, 200);
    assert.ok(String(jsRes.headers['content-type']).includes('javascript'));
    assert.equal(jsRes.headers['content-encoding'], 'gzip', 'Entry JS should be gzip compressed');
    assert.ok(String(jsRes.headers['cache-control']).includes('immutable'));

    // Stale/missing JS chunk MUST return 404 (NOT 200 HTML!)
    const missingChunkRes = await httpGet('/assets/stale-deleted-chunk-abc123.js');
    assert.equal(missingChunkRes.status, 404, 'Missing JS chunk must return 404, not SPA index.html');
    assert.ok(
      !String(missingChunkRes.headers['content-type']).includes('text/html'),
      'Missing JS chunk must NOT return text/html',
    );

    // Unknown API route MUST return 404 JSON (NOT 200 HTML!)
    const missingApiRes = await httpGet('/api/nonexistent-endpoint-check');
    assert.equal(missingApiRes.status, 404, 'Unknown /api/* route must return 404');
    assert.ok(String(missingApiRes.headers['content-type']).includes('application/json'));

    // Core JSON API endpoints & compression on large payloads
    const abhyasaRes = await httpGet('/api/abhyasa/exercises');
    assert.equal(abhyasaRes.status, 200);
    assert.equal(abhyasaRes.headers['content-encoding'], 'gzip', '/api/abhyasa/exercises must be gzip compressed');
    const abhyasaJson = JSON.parse(abhyasaRes.decodedText) as { exercises: unknown[] };
    assert.ok(abhyasaJson.exercises.length === 24, 'Expected 24 Abhyasa exercises');

    const audioManifestRes = await httpGet('/api/audio/manifest');
    assert.equal(audioManifestRes.status, 200);
    assert.equal(
      audioManifestRes.headers['content-encoding'],
      'gzip',
      '/api/audio/manifest must be gzip compressed',
    );

    const versionRes = await httpGet('/version.json');
    assert.equal(versionRes.status, 200);
    const versionJson = JSON.parse(versionRes.decodedText) as { buildId?: string };
    assert.ok(Boolean(versionJson.buildId), '/version.json must return buildId');

    const healthRes = await httpGet('/api/health');
    assert.equal(healthRes.status, 200);

    console.log(
      JSON.stringify(
        {
          status: 'ALL_MOBILE_PRODUCTION_CHECKS_PASSED',
          entryJsFile,
          entryJsRawKb: Number(entryJsSizeKb.toFixed(1)),
          entryJsGzipKb: Number((jsRes.rawBytes.length / 1024).toFixed(1)),
          totalCodeSplitJsChunks: jsFiles.length,
          precacheEntryCount: precacheUrls.length,
          abhyasaRawKb: Number((Buffer.byteLength(abhyasaRes.decodedText) / 1024).toFixed(1)),
          abhyasaGzipKb: Number((abhyasaRes.rawBytes.length / 1024).toFixed(1)),
          audioManifestRawKb: Number((Buffer.byteLength(audioManifestRes.decodedText) / 1024).toFixed(1)),
          audioManifestGzipKb: Number((audioManifestRes.rawBytes.length / 1024).toFixed(1)),
        },
        null,
        2,
      ),
    );
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
}

main().catch((err) => {
  console.error('[MobileProductionReadiness] FAILED:', err);
  process.exit(1);
});
