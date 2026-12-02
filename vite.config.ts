import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild
        ? [
            VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-push.js',
          'alshams_falcon_emblem.png',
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
          cacheId: 'alshams-v2026-fast-v6',
          importScripts: ['/sw-push.js'],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [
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
          // Precache ONLY the lightweight shell (~60KB) so first mobile boot is instant (no 20MB background download!)
          globPatterns: ['index.html', 'manifest.webmanifest', 'pwa-192x192.png', 'apple-touch-icon.png'],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'alshams-code-chunks-v6',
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
                cacheName: 'alshams-images-v6',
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
    server: {
      allowedHosts: true as const,
      // HMR and Vite dev WebSocket are disabled in cloud preview to prevent WebSocket closed errors
      hmr: false as const,
      ws: false as const,
      watch: null,
    },
  };
});
