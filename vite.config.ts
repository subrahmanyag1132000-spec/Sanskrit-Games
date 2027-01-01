import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {defineConfig} from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

function resolveBuildVersionMetadata(command: 'build' | 'serve') {
  let pkgVersion = '1.0.0';
  try {
    const pkgRaw = fs.readFileSync(path.resolve(ROOT_DIR, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    if (pkg.version && pkg.version !== '0.0.0') {
      pkgVersion = pkg.version;
    }
  } catch {
    // Fallback to default version string
  }

  const builtAt = new Date().toISOString();
  if (command === 'serve') {
    const devBuildId = process.env.SHABDAFUN_DEV_BUILD_ID?.trim() || 'dev-local';
    return {
      version: pkgVersion,
      buildId: devBuildId,
      builtAt,
    };
  }

  const explicitBuild = process.env.SHABDAFUN_BUILD_ID?.trim();
  const autoStamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const buildId = explicitBuild ? `${pkgVersion}-${explicitBuild}` : `${pkgVersion}-${autoStamp}`;

  return {
    version: pkgVersion,
    buildId,
    builtAt,
  };
}

export default defineConfig(({ command }) => {
  const buildMeta = resolveBuildVersionMetadata(command);

  return {
    define: {
      __SHABDAFUN_APP_VERSION__: JSON.stringify(buildMeta.version),
      __SHABDAFUN_BUILD_ID__: JSON.stringify(buildMeta.buildId),
      __SHABDAFUN_BUILT_AT__: JSON.stringify(buildMeta.builtAt),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        useCredentials: true,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: '/',
          name: 'ShabdaFun',
          short_name: 'ShabdaFun',
          description:
            'A playful Sanskrit learning app with interactive games, visual exercises, and animated picture flashcards.',
          theme_color: '#1D4ED8',
          background_color: '#FAF7F0',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['education', 'kids', 'games'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Prompt-driven activation: new SW waits cleanly until the learner taps Update Now (no mixed chunks or silent loops)
          skipWaiting: false,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          // Precache lightweight app shell HTML + JS/CSS chunks (icons and offline.html come from includeAssets).
          // Large images/audio/animations are cached on-demand or via the Offline Download Manager so initial install stays fast.
          globPatterns: ['index.html', 'assets/*.{js,css}'],
          globIgnores: [
            '**/version.json',
            '**/manifest.webmanifest',
            '**/assets/vocab-animations/**',
            '**/assets/aistudio/**',
            '**/src/assets/**',
            '**/audio/**',
            '**/shabdafun-audio/**',
          ],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          // Disable Workbox CacheFirst NavigationRoute so top-level web navigations and /__cookie_check.html always reach the network first
          navigateFallback: null,
          runtimeCaching: [
            // Never cache live version manifest or update check endpoints
            {
              urlPattern: ({ url }) =>
                url.pathname === '/version.json' || url.pathname === '/api/app-version',
              handler: 'NetworkOnly',
            },
            // Always fetch fresh PWA manifest with fast fallback for offline reopen
            {
              urlPattern: ({ url }) =>
                url.pathname === '/manifest.webmanifest' || url.pathname === '/manifest.json',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'shabdafun-sw-manifest-v1',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            // Never intercept AI Studio / Cloud Run / Firebase auth handshakes or Vite dev module endpoints
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/__') ||
                url.pathname.startsWith('/_auth') ||
                url.pathname.startsWith('/@') ||
                (url.pathname.startsWith('/src/') && !url.pathname.startsWith('/src/assets/')) ||
                url.pathname.startsWith('/node_modules/'),
              handler: 'NetworkOnly',
            },
            // Never cache Firebase Auth, Firestore, Google sign-in, or private learner data
            {
              urlPattern:
                /^https:\/\/(firestore|identitytoolkit|securetoken|firebaseinstallations|firebasestorage|apis|accounts)\.(googleapis|google)\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/.*\.firebaseapp\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            // Never cache private/authenticated/mutating backend API endpoints
            {
              urlPattern:
                /\/api\/(auth|learner|developer|admin|progress|stars|leaderboard|site-config|contextual-media)\b/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern:
                /\/api\/audio\/(generate|upload|delete|publish|batch|job|dev-manifest|studio|status|rebuild)\b/i,
              handler: 'NetworkOnly',
            },
            // Top-level HTML web page navigations: always NetworkFirst so web usage & auth redirects never stall, with offline fallback
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' &&
                !url.pathname.startsWith('/__') &&
                !url.pathname.startsWith('/_auth') &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/shabdafun-audio/') &&
                !url.pathname.startsWith('/audio/') &&
                !url.pathname.startsWith('/media/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'shabdafun-sw-pages-v3',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
                plugins: [
                  {
                    handlerDidError: async () => {
                      const cachedApp = await caches.match('/index.html', { ignoreSearch: true });
                      if (cachedApp) return cachedApp;
                      const cachedOffline = await caches.match('/offline.html', {
                        ignoreSearch: true,
                      });
                      if (cachedOffline) return cachedOffline;
                      return Response.error();
                    },
                  },
                ],
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/assets\/vocab-animations\/.*\.svg$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'shabdafun-sw-vocab-anim-v1',
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/assets\/abhyasa-(anim|l1|l2|l3|l4|l5|l6|l7|l8|l9|l10|l11|l12|l13|l14|l15|l16|l17)\/.*\.webp$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shabdafun-sw-abhyasa-anim-v1',
                expiration: {
                  maxEntries: 2000,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/(assets|src\/assets|media)\/.*\.(png|jpg|jpeg|webp|svg|ico)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'shabdafun-sw-static-images-v1',
                expiration: {
                  maxEntries: 350,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/(audio|shabdafun-audio|assets\/aistudio)\/.*\.(wav|mp3|ogg|m4a)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shabdafun-sw-vexyl-audio-v2',
                expiration: {
                  maxEntries: 420,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/shabdafun-audio\/manifest\/audio-manifest\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'shabdafun-sw-content-cache-v2',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/api\/(abhyasa\/exercises|audio\/manifest|audio\/availability)$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'shabdafun-sw-content-cache-v2',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
        },
      }),
      // Automatically writes dist/version.json with the exact buildId embedded in the production JS bundle
      {
        name: 'shabdafun-version-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(buildMeta, null, 2) + '\n',
              'utf8',
            );
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          const buildOnlyAssetPattern =
            /(_sheet\d*_|_bg_|^opt_ganesha_boy_intro_|^asti_clean_stage_)/i;
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
              filter: (sourcePath: string) => {
                const base = path.basename(sourcePath);
                return !buildOnlyAssetPattern.test(base);
              },
            });
          }
          const distAiStudioDir = path.resolve(distDir, 'assets', 'aistudio');
          if (fs.existsSync(distAiStudioDir)) {
            fs.rmSync(distAiStudioDir, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'motion/react',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'workbox-window',
      ],
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/motion/') || id.includes('/framer-motion/')) return 'vendor-motion';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true as const,
      fs: {
        deny: ['.env', '.env.*', '.git', 'version-backups', 'developer-staging', 'audio-library/admin-auth.json'],
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
