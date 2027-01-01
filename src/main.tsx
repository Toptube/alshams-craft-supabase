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
import { isEmailActiveAdmin } from './lib/adminRoles';
import './index.css';

// شبكة أمان للـchunks الناقصة — قبل أي import ديناميكي، مرة واحدة بس في الجلسة عشان ما يحصلش loop
const PRELOAD_RECOVERED_KEY = 'alshams_preload_recovered';
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      if (sessionStorage.getItem(PRELOAD_RECOVERED_KEY) === '1') return;
      sessionStorage.setItem(PRELOAD_RECOVERED_KEY, '1');
      event.preventDefault();
      window.location.reload();
    } catch {
      // ignore storage errors
    }
  });
  window.addEventListener(
    'load',
    () => {
      try {
        sessionStorage.removeItem(PRELOAD_RECOVERED_KEY);
      } catch {
        // ignore storage errors
      }
    },
    { once: true }
  );
}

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

const SW_RELOAD_GUARD_KEY = 'alshams_sw_reload_guard_ts';
const canAutoReloadForSw = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || '0');
    if (last && Date.now() - last < 15_000) return false;
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
};

const showUpdatingBanner = () => {
  try {
    if (typeof document === 'undefined' || document.getElementById('alshams-sw-updating-banner')) return;
    const el = document.createElement('div');
    el.id = 'alshams-sw-updating-banner';
    el.setAttribute('dir', 'rtl');
    el.textContent = 'جاري تحديث النسخة...';
    el.style.cssText =
      'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
      'background:#0C1427;color:#F7F3EA;border:1px solid #EA580C;border-radius:999px;' +
      'padding:8px 18px;font-size:13px;font-weight:800;font-family:inherit;box-shadow:0 8px 24px rgba(0,0,0,.25);';
    document.body?.appendChild(el);
  } catch {}
};

// Automatic PWA update handling: immediately activates new versions with strict anti-loop guards.
// In dev mode, unregister any stale Service Worker so it never hijacks Vite module requests.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.DEV) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloadedForNewSw = false;
    let hasTriggeredUpdate = false;

    const triggerSafeReload = () => {
      if (hasReloadedForNewSw) return;
      if (!canAutoReloadForSw()) return;
      hasReloadedForNewSw = true;
      showUpdatingBanner();
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Do not reload on very first SW installation when no prior controller existed
      if (!hadController && !(window as any).__alshamsUserApprovedReload) return;
      triggerSafeReload();
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        if (hasTriggeredUpdate) return;
        hasTriggeredUpdate = true;
        try {
          (window as any).__alshamsWebUpdatePending = true;
          showUpdatingBanner();
          window.dispatchEvent(new CustomEvent('alshams-web-update-available'));
        } catch {}
        if (canAutoReloadForSw()) {
          hasReloadedForNewSw = true;
          void updateSW(true);
        }
      },
      onRegisteredSW(_swUrl, r) {
        if (!r) return;
        try {
          (window as any).__alshamsSwRegistration = r;
          if (r.waiting && !hasTriggeredUpdate) {
            hasTriggeredUpdate = true;
            (window as any).__alshamsWebUpdatePending = true;
            showUpdatingBanner();
            window.dispatchEvent(new CustomEvent('alshams-web-update-available'));
            if (canAutoReloadForSw()) {
              hasReloadedForNewSw = true;
              void updateSW(true);
            }
          }
        } catch {}
        let lastCheckAt = Date.now();
        const safeCheckUpdate = () => {
          const now = Date.now();
          if (now - lastCheckAt < 15 * 60 * 1000) return;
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
    (window as any).__alshamsTriggerSwUpdate = () => {
      (window as any).__alshamsUserApprovedReload = true;
      showUpdatingBanner();
      return updateSW(true);
    };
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
      let cachedEmail = '';
      try {
        cachedEmail = JSON.parse(rawProfile)?.email || '';
      } catch {}
      if (isEmailActiveAdmin(cachedEmail)) {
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
    const raw = localStorage.getItem('alshams_profile');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return isEmailActiveAdmin(parsed?.email);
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
