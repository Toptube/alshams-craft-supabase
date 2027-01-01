import { Suspense, lazy } from 'react';
import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { initGlobalButtonFeedback } from './lib/sounds';
import { capturePendingReferralCodeFromUrl } from './services/referralSystemService';
import { installRuntimeApiInterceptor } from './lib/runtimeConfig';
import { installGlobalErrorHandlers } from './services/telemetry';
import { installNativeOAuthCallbackListener } from './lib/nativeOAuthHandler';
import './index.css';

const SuperAdminUiCustomizer = lazy(() =>
  import('./components/admin/SuperAdminUiCustomizer.tsx').then((m) => ({
    default: m.SuperAdminUiCustomizer,
  }))
);

installRuntimeApiInterceptor();
installGlobalErrorHandlers();
installNativeOAuthCallbackListener();
initGlobalButtonFeedback();
capturePendingReferralCodeFromUrl();

// Apply saved global text/UI zoom scale (50%–200%) immediately on boot before first paint
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  try {
    const rawScale = localStorage.getItem('alshams_text_scale');
    if (rawScale !== null) {
      const parsed = Number(rawScale);
      if (Number.isFinite(parsed)) {
        const clamped = Math.min(200, Math.max(50, Math.round(parsed / 10) * 10));
        document.documentElement.style.setProperty('--alshams-text-scale', String(clamped / 100));
      }
    }
  } catch {
    // ignore storage errors
  }
}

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

// Controlled background PWA auto-update (strict cooldown prevents reload loops on mobile browsers)
// In dev mode, unregister any stale Service Worker so it never hijacks Vite module requests
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.DEV) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    let hasReloadedForNewSw = false;
    const hadControllerInitially = Boolean(navigator.serviceWorker.controller);
    const SW_RELOAD_COOLDOWN_KEY = 'alshams_sw_last_reload_at';
    const SW_COOLDOWN_MS = 3 * 60 * 1000;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadControllerInitially || hasReloadedForNewSw) return;
      try {
        const lastReload = Number(sessionStorage.getItem(SW_RELOAD_COOLDOWN_KEY) || 0);
        if (lastReload && Date.now() - lastReload < SW_COOLDOWN_MS) return;
        sessionStorage.setItem(SW_RELOAD_COOLDOWN_KEY, String(Date.now()));
      } catch {}
      hasReloadedForNewSw = true;
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        try {
          (window as any).__alshamsWebUpdatePending = true;
          window.dispatchEvent(new CustomEvent('alshams-web-update-available'));
        } catch {}
        try {
          const lastReload = Number(sessionStorage.getItem(SW_RELOAD_COOLDOWN_KEY) || 0);
          if (lastReload && Date.now() - lastReload < SW_COOLDOWN_MS) return;
        } catch {}
        updateSW(true);
      },
      onRegisteredSW(_swUrl, r) {
        if (!r) return;
        try {
          (window as any).__alshamsSwRegistration = r;
          if (r.waiting) {
            (window as any).__alshamsWebUpdatePending = true;
            window.dispatchEvent(new CustomEvent('alshams-web-update-available'));
          }
        } catch {}
        let lastCheckAt = Date.now();
        const safeCheckUpdate = () => {
          const now = Date.now();
          if (now - lastCheckAt < 10 * 60 * 1000) return;
          lastCheckAt = now;
          r.update().catch(() => {});
        };
        setInterval(safeCheckUpdate, 15 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            safeCheckUpdate();
          }
        });
      },
    });
    (window as any).__alshamsTriggerSwUpdate = () => updateSW(true);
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

// Parallel route-aware module warm-up: starts downloading the exact active view chunk
// alongside App so first screen renders in ONE round trip instead of a 2-step waterfall.
if (typeof window !== 'undefined') {
  try {
    const pathname = (window.location.pathname || '/').toLowerCase();
    const rawProfile = localStorage.getItem('alshams_profile');
    if (/^\/(?:store|s|w)\/[^/]+/.test(pathname)) {
      void import('./components/store/PublicStorefrontView.tsx');
    } else if (/^\/market(?:place)?(?:\/|$)/.test(pathname)) {
      void import('./components/marketplace/MarketplaceView.tsx');
    } else if (rawProfile) {
      const lower = rawProfile.toLowerCase();
      if (lower.includes('hmb.top.tube@gmail.com')) {
        void import('./components/admin/AdminDashboard.tsx');
      } else {
        void import('./components/home/WorkshopHomeScreen.tsx');
      }
    } else if (pathname === '/' || pathname === '') {
      void import('./components/landing/LandingPage.tsx');
    }
  } catch {}
}

const isCachedSuperAdmin = (() => {
  if (typeof window === 'undefined') return false;
  try {
    const raw = (localStorage.getItem('alshams_profile') || '').toLowerCase();
    return raw.includes('hmb.top.tube@gmail.com');
  } catch {
    return false;
  }
})();

if (typeof window === 'undefined' || !(window as any).__alshamsNativeHandoffInProgress) {
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
      {isCachedSuperAdmin && (
        <Suspense fallback={null}>
          <SuperAdminUiCustomizer />
        </Suspense>
      )}
    </ErrorBoundary>
  );
}
