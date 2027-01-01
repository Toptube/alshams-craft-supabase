import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';
  const buildId = isBuild
    ? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    : 'dev';
  return {
    define: {
      __ALSHAMS_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild
        ? [
            ({
              name: 'alshams-web-version-manifest',
              generateBundle() {
                this.emitFile({
                  type: 'asset',
                  fileName: 'web-version.json',
                  source: JSON.stringify(
                    {
                      buildId,
                      builtAt: new Date().toISOString(),
                    },
                    null,
                    2
                  ),
                });
              },
            } satisfies Plugin),
            VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-push.js',
          'alshams_falcon_emblem.png',
          'jewel_falcon_icon.png',
          'jewel_falcon_search_icon.png',
          'jewel_shamosa_search_icon.png',
          'brand_icon_light.png',
        ],
        manifest: {
          id: '/',
          name: 'منظومة الشمساوية لورش الحرف اليدوية',
          short_name: 'الشمساوية',
          description:
            'منظومة الشمساوية السحابية لإدارة الورش والتكاليف والمخزون والمتاجر واستقبال تنبيهات الطلبيات.',
          theme_color: '#0C1427',
          background_color: '#F2ECE1',
          display: 'standalone',
          orientation: 'any',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
          prefer_related_applications: false,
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
          shortcuts: [
            {
              name: 'متجري وطلبات العملاء',
              short_name: 'متجري',
              url: '/my-store',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'سوق الشمساوية',
              short_name: 'السوق',
              url: '/market',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'مجتمع عيلة الشمساوية',
              short_name: 'العيلة',
              url: '/family',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          cacheId: 'alshams-v2026-fast-v8',
          importScripts: ['/sw-push.js'],
          skipWaiting: false,
          clientsClaim: false,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [
            /^\/web-version\.json/,
            /^\/android-ota\.json/,
            /^\/api\//,
            /^\/ws\//,
            /^\/go\//,
            /^\/about/,
            /^\/our-story/,
            /^\/story/,
            /^\/free-calculator/,
            /^\/calculator-free/,
            /^\/pricing-calculator/,
            /^\/product\//,
            /^\/p\//,
            /^\/store\//,
            /^\/s\//,
            /^\/w\//,
            /^\/supplier\//,
            /^\/suppliers-market/,
            /^\/market/,
            /^\/c\//,
            /^\/client/,
          ],
          // Precache ONLY index.html via globPatterns (includeAssets + manifest are added automatically without duplicates!)
          globPatterns: ['index.html'],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'alshams-code-chunks-v7',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|webp|svg|ico)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'alshams-images-v7',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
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
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'classic',
        },
      }),
          ]
        : [
            {
              name: 'alshams-dev-pwa-stub',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
              },
            },
          ]),
    ],
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Keep Vite preload helper out of lazy chunks (e.g., jspdf dynamic imports)
            if (id.includes('vite/preload-helper')) {
              return 'vendor-react';
            }
            if (!id.includes('node_modules')) return;
            // Core eager runtime libraries only — let Rolldown keep heavy lazy-only libraries
            // (recharts, jspdf, html2canvas, xlsx, html5-qrcode, jsbarcode) strictly in lazy chunks!
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/') ||
              id.includes('/node_modules/react-is/') ||
              id.includes('/node_modules/tslib/') ||
              id.includes('/node_modules/clsx/') ||
              id.includes('/node_modules/tailwind-merge/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('/node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (
              id.includes('/node_modules/motion/') ||
              id.includes('/node_modules/framer-motion/') ||
              id.includes('/node_modules/motion-dom/') ||
              id.includes('/node_modules/motion-utils/')
            ) {
              return 'vendor-motion';
            }
            if (id.includes('/node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        '@supabase/supabase-js',
        'dexie',
        'canvas-confetti',
        'motion/react',
        '@capacitor/core',
        '@capacitor/app',
      ],
    },
    server: {
      allowedHosts: true as const,
      watch: {
        ignored: [
          '**/dist/**',
          '**/android/**',
          '**/android-native-src/**',
          '**/electron/**',
          '**/data/**',
          '**/worker/**',
          '**/public/android-ota.json',
        ],
      },
      ...(process.env.VITE_CLOUD_PREVIEW === '1' ||
      process.env.K_SERVICE ||
      process.env.CLOUD_RUN_TIMEOUT_SECONDS
        ? {
            // HMR and Vite dev WebSocket are disabled only in cloud preview to prevent WebSocket closed errors
            hmr: false as const,
            ws: false as const,
          }
        : {}),
    },
  };
});
