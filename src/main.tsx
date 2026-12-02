import { Suspense, lazy } from 'react';
import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { initGlobalButtonFeedback } from './lib/sounds';
import { capturePendingReferralCodeFromUrl } from './services/referralSystemService';
import { installRuntimeApiInterceptor } from './lib/runtimeConfig';
import './index.css';

const SuperAdminUiCustomizer = lazy(() =>
  import('./components/admin/SuperAdminUiCustomizer.tsx').then((m) => ({
    default: m.SuperAdminUiCustomizer,
  }))
);

installRuntimeApiInterceptor();
initGlobalButtonFeedback();
capturePendingReferralCodeFromUrl();

// Auto-recover once per session if a stale Service Worker or old HTML references a rotated Vite chunk hash
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const reloadKey = 'alshams_preload_reloaded';
      if (!sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, String(Date.now()));
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      // ignore storage errors
    }
  });
}

// Instant background PWA auto-update (refreshes automatically the moment a new Cloudflare deploy activates)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    let hasReloadedForNewSw = false;
    const hadControllerInitially = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadControllerInitially || hasReloadedForNewSw) return;
      hasReloadedForNewSw = true;
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        updateSW(true);
      },
      onRegisteredSW(_swUrl, r) {
        if (!r) return;
        // Defer first update check slightly so it never competes with login/boot network traffic
        setTimeout(() => {
          r.update().catch(() => {});
        }, 8000);
        setInterval(() => {
          r.update().catch(() => {});
        }, 5 * 60 * 1000);
        const triggerUpdate = () => {
          if (document.visibilityState === 'visible') {
            r.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', triggerUpdate);
        window.addEventListener('focus', triggerUpdate);
      },
    });
  } catch (swErr) {
    console.warn('[PWA] Safe SW bootstrap notice:', swErr);
  }
}

// Silently intercept any benign WebSocket disconnection events in preview iframe
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const msg = event?.reason?.message || String(event?.reason || '');
    if (
      msg.includes('WebSocket') ||
      msg.includes('websocket') ||
      msg.includes('WebSocket closed without opened') ||
      msg.includes('SendBeforeConnectError')
    ) {
      event.preventDefault();
    }
  });

  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    if (
      msg.includes('WebSocket') ||
      msg.includes('websocket') ||
      msg.includes('WebSocket closed without opened') ||
      msg.includes('SendBeforeConnectError')
    ) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
    <Suspense fallback={null}>
      <SuperAdminUiCustomizer />
    </Suspense>
  </ErrorBoundary>
);
