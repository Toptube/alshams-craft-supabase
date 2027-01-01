import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLOUDFLARE_LIVE_URL,
  downloadAndInstallNativeApkUpdate,
  getNativeAppVersionInfo,
  isAndroidNativeApp,
  prefetchNativeApkUpdateSilently,
} from '../lib/shamsNativeBridge';
import { shouldDeferHeavyMedia } from '../lib/dataSaverPrefs';

export type AppRuntimePlatform =
  | 'android_apk'
  | 'electron_win'
  | 'electron_linux'
  | 'ios_safari'
  | 'web_pwa';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'up_to_date'
  | 'offline'
  | 'needs_permission'
  | 'error';

export interface AppUpdateState {
  isOnline: boolean;
  platform: AppRuntimePlatform;
  hasUpdate: boolean;
  status: AppUpdateStatus;
  downloadPercent: number;
  currentVersion: string;
  latestVersion: string;
  latestVersionCode: number;
  downloadUrl: string;
  releaseNotes: string;
  noticeText: string;
  bannerDismissed: boolean;
  prefetchedReady: boolean;
}

interface DesktopUpdaterBridge {
  getState?: () => Promise<{
    status?: string;
    percent?: number;
    version?: string;
    currentVersion?: string;
  }>;
  checkForUpdates?: () => Promise<{
    ok?: boolean;
    status?: string;
    version?: string;
    currentVersion?: string;
  }>;
  installUpdate?: () => Promise<{ ok?: boolean; installing?: boolean; downloading?: boolean }>;
  onStateChange?: (
    cb: (payload: {
      status?: string;
      percent?: number;
      version?: string;
      currentVersion?: string;
    }) => void
  ) => () => void;
}

interface AndroidOtaManifest {
  appId?: string;
  versionCode?: number;
  versionName?: string;
  downloadUrl?: string;
  releaseNotesAr?: string;
}

const KNOWN_WEB_BUILD_KEY = 'alshams_known_ota_build_v1';
const ANDROID_OTA_LIVE_URL = `${CLOUDFLARE_LIVE_URL}/android-ota.json`;

export function detectAppRuntimePlatform(): AppRuntimePlatform {
  if (isAndroidNativeApp()) return 'android_apk';
  if (typeof window !== 'undefined') {
    const desktop = (window as any)?.alshamsDesktop;
    if (desktop?.isDesktop) {
      const p = String(desktop.platform || '').toLowerCase();
      return p.includes('linux') ? 'electron_linux' : 'electron_win';
    }
    const ua = navigator.userAgent || '';
    const isIos =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIos) return 'ios_safari';
  }
  return 'web_pwa';
}

function getDesktopUpdater(): DesktopUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  return ((window as any)?.alshamsDesktop?.updater as DesktopUpdaterBridge | undefined) || null;
}

async function fetchLatestAndroidOtaManifest(): Promise<AndroidOtaManifest | null> {
  const candidates = isAndroidNativeApp()
    ? [`${ANDROID_OTA_LIVE_URL}?t=${Date.now()}`, `/android-ota.json?t=${Date.now()}`]
    : [`/android-ota.json?t=${Date.now()}`, `${ANDROID_OTA_LIVE_URL}?t=${Date.now()}`];

  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = (await res.json()) as AndroidOtaManifest;
      if (data && typeof data.versionCode === 'number') {
        return data;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Cleanly refreshes Service Worker & caches on Web / Safari / iOS PWA
 * so the user immediately gets the newest deployed version without stale assets.
 */
async function performCleanWebOrSafariRefresh(): Promise<void> {
  try {
    const triggerSw = (window as any)?.__alshamsTriggerSwUpdate;
    if (typeof triggerSw === 'function') {
      await Promise.race([
        Promise.resolve(triggerSw()),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    }
  } catch {}

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          try {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch {}
        })
      );
    }
  } catch {}

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.includes('workbox-precache') || k.includes('alshams-code-chunks'))
          .map((k) => caches.delete(k).catch(() => false))
      );
    }
  } catch {}

  window.location.reload();
}

export function useAppUpdateStatus() {
  const platformRef = useRef<AppRuntimePlatform>(detectAppRuntimePlatform());
  const platform = platformRef.current;

  const [state, setState] = useState<AppUpdateState>(() => ({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    platform,
    hasUpdate: typeof window !== 'undefined' && Boolean((window as any).__alshamsWebUpdatePending),
    status:
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'offline'
        : typeof window !== 'undefined' && Boolean((window as any).__alshamsWebUpdatePending)
        ? 'available'
        : 'idle',
    downloadPercent: 0,
    currentVersion: '',
    latestVersion: '',
    latestVersionCode: 0,
    downloadUrl: '',
    releaseNotes: '',
    noticeText: '',
    bannerDismissed: false,
    prefetchedReady: false,
  }));

  const checkingRef = useRef(false);
  const prefetchedVersionRef = useRef<number>(0);
  const clearNoticeTimerRef = useRef<number | null>(null);

  const showEphemeralNotice = useCallback((text: string, ms = 4200) => {
    if (clearNoticeTimerRef.current !== null) {
      window.clearTimeout(clearNoticeTimerRef.current);
    }
    setState((prev) => ({ ...prev, noticeText: text }));
    clearNoticeTimerRef.current = window.setTimeout(() => {
      setState((prev) => (prev.noticeText === text ? { ...prev, noticeText: '' } : prev));
    }, ms);
  }, []);

  const checkNow = useCallback(
    async (manual = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setState((prev) => ({
          ...prev,
          isOnline: false,
          status: 'offline',
        }));
        if (manual) {
          showEphemeralNotice('أنت تعمل أوفلاين حالياً — سيتم الفحص والتحديث تلقائياً عند عودة الإنترنت.');
        }
        return;
      }

      if (checkingRef.current) return;
      checkingRef.current = true;
      setState((prev) => ({
        ...prev,
        isOnline: true,
        status: prev.hasUpdate ? prev.status : 'checking',
      }));

      try {
        // 1. Electron Desktop (Windows EXE / Linux AppImage & DEB)
        if (platform === 'electron_win' || platform === 'electron_linux') {
          const updater = getDesktopUpdater();
          if (updater?.checkForUpdates) {
            const res = await updater.checkForUpdates().catch(() => null);
            const nextStatus = res?.status || 'idle';
            if (nextStatus === 'ready' || nextStatus === 'available' || nextStatus === 'downloading') {
              setState((prev) => ({
                ...prev,
                hasUpdate: true,
                status: nextStatus as AppUpdateStatus,
                latestVersion: res?.version || prev.latestVersion,
                currentVersion: res?.currentVersion || prev.currentVersion,
                bannerDismissed: false,
              }));
              return;
            }
            setState((prev) => ({
              ...prev,
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: res?.currentVersion || prev.currentVersion,
            }));
            if (manual) {
              showEphemeralNotice('التطبيق محدّث على أحدث إصدار متاح ✅');
            }
            return;
          }
        }

        // 2. Android APK (in-place update over same com.alshams.craft package)
        if (platform === 'android_apk') {
          const [localInfo, remote] = await Promise.all([
            getNativeAppVersionInfo(),
            fetchLatestAndroidOtaManifest(),
          ]);

          if (localInfo && remote && typeof remote.versionCode === 'number') {
            if (remote.versionCode > localInfo.versionCode && remote.downloadUrl) {
              const targetCode = remote.versionCode;
              const targetUrl = remote.downloadUrl;
              const alreadyPrefetched = prefetchedVersionRef.current === targetCode;

              setState((prev) => ({
                ...prev,
                hasUpdate: true,
                status: alreadyPrefetched ? 'ready' : 'available',
                currentVersion: localInfo.versionName,
                latestVersion: remote.versionName || `1.0.${targetCode}`,
                latestVersionCode: targetCode,
                downloadUrl: targetUrl,
                releaseNotes:
                  remote.releaseNotesAr ||
                  `تحسينات في الأداء والاستقرار (الإصدار v${remote.versionName || `1.0.${targetCode}`}).`,
                bannerDismissed: false,
                prefetchedReady: alreadyPrefetched,
              }));

              // Quiet Google-Play-style background pre-download (respects Data Saver on cellular)
              if (!alreadyPrefetched && !shouldDeferHeavyMedia()) {
                void prefetchNativeApkUpdateSilently(targetUrl, targetCode).then((ok) => {
                  if (ok) {
                    prefetchedVersionRef.current = targetCode;
                    setState((prev) =>
                      prev.latestVersionCode === targetCode
                        ? { ...prev, status: 'ready', downloadPercent: 100, prefetchedReady: true }
                        : prev
                    );
                  }
                });
              }
              return;
            }
            setState((prev) => ({
              ...prev,
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: localInfo.versionName,
              latestVersion: remote.versionName || localInfo.versionName,
            }));
            if (manual) {
              showEphemeralNotice(`أنت على أحدث إصدار (v${localInfo.versionName}) ✅`);
            }
            return;
          }

          // Fallback when running an older APK before getAppVersionInfo existed
          if (remote?.downloadUrl && remote?.versionName) {
            const seenCode = Number(localStorage.getItem(KNOWN_WEB_BUILD_KEY) || 0);
            const hasNew = Boolean(seenCode && remote.versionCode && remote.versionCode > seenCode);
            if (!seenCode && remote.versionCode) {
              try {
                localStorage.setItem(KNOWN_WEB_BUILD_KEY, String(remote.versionCode));
              } catch {}
            }
            setState((prev) => ({
              ...prev,
              hasUpdate: hasNew,
              status: hasNew ? 'available' : manual ? 'up_to_date' : 'idle',
              latestVersion: remote.versionName || '',
              downloadUrl: remote.downloadUrl || '',
              releaseNotes: remote.releaseNotesAr || '',
              bannerDismissed: hasNew ? false : prev.bannerDismissed,
            }));
            if (manual && !hasNew) {
              showEphemeralNotice('تم فحص التحديثات — التطبيق جاهز ومحدّث ✅');
            }
            return;
          }
        }

        // 3. Safari / iOS PWA & Web PWA
        let swHasWaiting = Boolean((window as any).__alshamsWebUpdatePending);
        if ('serviceWorker' in navigator) {
          try {
            const reg =
              ((window as any).__alshamsSwRegistration as ServiceWorkerRegistration | undefined) ||
              (await navigator.serviceWorker.getRegistration('/'));
            if (reg) {
              await reg.update().catch(() => {});
              if (reg.waiting || reg.installing) {
                swHasWaiting = true;
              }
            }
          } catch {}
        }

        // Lightweight version-stamp check for Safari/iOS standalone PWAs (where SW update events can lag)
        let remoteVersionFound = '';
        let remoteNotesFound = '';
        const ota = await fetchLatestAndroidOtaManifest();
        if (ota?.versionCode) {
          const prevSeen = Number(localStorage.getItem(KNOWN_WEB_BUILD_KEY) || 0);
          if (!prevSeen) {
            try {
              localStorage.setItem(KNOWN_WEB_BUILD_KEY, String(ota.versionCode));
            } catch {}
          } else if (ota.versionCode > prevSeen) {
            swHasWaiting = true;
            remoteVersionFound = ota.versionName || '';
            remoteNotesFound = ota.releaseNotesAr || '';
          }
        }

        if (swHasWaiting) {
          setState((prev) => ({
            ...prev,
            hasUpdate: true,
            status: 'available',
            latestVersion: remoteVersionFound || prev.latestVersion,
            releaseNotes:
              remoteNotesFound ||
              prev.releaseNotes ||
              'تحديثات وتحسينات جديدة في السرعة والأداء والاستقرار.',
            bannerDismissed: false,
          }));
          return;
        }

        setState((prev) => ({
          ...prev,
          hasUpdate: false,
          status: manual ? 'up_to_date' : 'idle',
        }));

        if (manual) {
          showEphemeralNotice('تم التحديث والمزامنة — أنت على أحدث نسخة ✅');
        }
      } catch {
        setState((prev) => ({
          ...prev,
          status: prev.hasUpdate ? prev.status : 'idle',
        }));
      } finally {
        checkingRef.current = false;
      }
    },
    [platform, showEphemeralNotice]
  );

  const applyUpdate = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showEphemeralNotice('أنت أوفلاين حالياً — اتصل بالإنترنت لتنزيل التحديث.');
      return;
    }

    // 1. Electron Desktop: silent in-place update (same appId, no conflict)
    if (platform === 'electron_win' || platform === 'electron_linux') {
      const updater = getDesktopUpdater();
      if (updater?.installUpdate) {
        setState((prev) => ({
          ...prev,
          status: prev.status === 'ready' ? 'ready' : 'downloading',
        }));
        showEphemeralNotice(
          state.status === 'ready'
            ? 'جاري تثبيت التحديث وإعادة تشغيل التطبيق تلقائياً...'
            : 'جاري تنزيل التحديث في الخلفية...'
        );
        await updater.installUpdate().catch(() => null);
        return;
      }
    }

    // 2. Android APK: reuse silently pre-downloaded APK or download & install directly over com.alshams.craft in-place
    if (platform === 'android_apk') {
      const targetUrl =
        state.downloadUrl ||
        'https://github.com/Toptube/alshams-craft-supabase/releases/download/android-latest/alshamsawya-latest.apk';

      setState((prev) => ({
        ...prev,
        status: prev.prefetchedReady ? 'ready' : 'downloading',
        downloadPercent: prev.prefetchedReady ? 100 : 5,
      }));
      showEphemeralNotice(
        state.prefetchedReady
          ? 'التحديث جاهز بالفعل — جاري فتح نافذة التثبيت الفوري...'
          : 'جاري تنزيل التحديث بهدوء وتثبيته فوق النسخة الحالية بدون تعارض...'
      );

      const res = await downloadAndInstallNativeApkUpdate(
        targetUrl,
        (percent) => {
          setState((prev) => ({ ...prev, status: 'downloading', downloadPercent: percent }));
        },
        state.latestVersionCode || undefined
      );

      if (res.needsInstallPermission) {
        setState((prev) => ({ ...prev, status: 'needs_permission' }));
        showEphemeralNotice(
          'اسمح بتثبيت التحديثات لتطبيق الشمساوية مرة واحدة فقط ثم اضغط على التحديث مجدداً.',
          6500
        );
        return;
      }

      if (res.started) {
        setState((prev) => ({
          ...prev,
          status: 'ready',
          downloadPercent: 100,
          prefetchedReady: true,
        }));
        showEphemeralNotice('التحديث جاهز — اضغط «تحديث» لإتمام الترقية فوق نفس التطبيق.');
        return;
      }

      setState((prev) => ({ ...prev, status: 'available', downloadPercent: 0 }));
      showEphemeralNotice('تعذر تنزيل التحديث — تأكد من الإنترنت وحاول مرة أخرى.');
      return;
    }

    // 3. Safari / iOS / Web PWA: update stored version stamp, flush stale cache, reload cleanly
    try {
      const ota = await fetchLatestAndroidOtaManifest();
      if (ota?.versionCode) {
        localStorage.setItem(KNOWN_WEB_BUILD_KEY, String(ota.versionCode));
      }
    } catch {}
    showEphemeralNotice('جاري تحديث التطبيق لأحدث إصدار...');
    await performCleanWebOrSafariRefresh();
  }, [platform, state.downloadUrl, state.latestVersionCode, state.prefetchedReady, state.status, showEphemeralNotice]);

  const dismissBanner = useCallback(() => {
    setState((prev) => ({ ...prev, bannerDismissed: true, noticeText: '' }));
  }, []);

  // Track online/offline live
  useEffect(() => {
    const onOnline = () => {
      setState((prev) => ({
        ...prev,
        isOnline: true,
        status: prev.hasUpdate ? prev.status : 'idle',
      }));
      void checkNow(false);
    };
    const onOffline = () => {
      setState((prev) => ({
        ...prev,
        isOnline: false,
        status: 'offline',
      }));
    };
    const onWebUpdateReady = () => {
      setState((prev) => ({
        ...prev,
        hasUpdate: true,
        status: 'available',
        bannerDismissed: false,
      }));
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('alshams-web-update-available', onWebUpdateReady);

    // Subscribe to Electron live updater state if running on Desktop
    let unsubDesktop: (() => void) | null = null;
    const desktopUpdater = getDesktopUpdater();
    if (desktopUpdater) {
      void desktopUpdater
        .getState?.()
        .then((s) => {
          if (!s) return;
          const has = s.status === 'ready' || s.status === 'available' || s.status === 'downloading';
          setState((prev) => ({
            ...prev,
            hasUpdate: has,
            status: has ? (s.status as AppUpdateStatus) : prev.status,
            downloadPercent: Number(s.percent) || 0,
            latestVersion: s.version || prev.latestVersion,
            currentVersion: s.currentVersion || prev.currentVersion,
          }));
        })
        .catch(() => {});

      if (desktopUpdater.onStateChange) {
        unsubDesktop = desktopUpdater.onStateChange((s) => {
          const has = s.status === 'ready' || s.status === 'available' || s.status === 'downloading';
          setState((prev) => ({
            ...prev,
            hasUpdate: has,
            status: has
              ? (s.status as AppUpdateStatus)
              : s.status === 'checking'
              ? 'checking'
              : prev.isOnline
              ? 'idle'
              : 'offline',
            downloadPercent: Number(s.percent) || 0,
            latestVersion: s.version || prev.latestVersion,
            currentVersion: s.currentVersion || prev.currentVersion,
            bannerDismissed: has ? false : prev.bannerDismissed,
          }));
        });
      }
    }

    // Gentle initial check after boot (non-blocking) + periodic every 20 mins
    const bootTimer = window.setTimeout(() => {
      void checkNow(false);
    }, 3500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkNow(false);
      }
    }, 20 * 60 * 1000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('alshams-web-update-available', onWebUpdateReady);
      if (unsubDesktop) unsubDesktop();
      window.clearTimeout(bootTimer);
      window.clearInterval(interval);
      if (clearNoticeTimerRef.current !== null) {
        window.clearTimeout(clearNoticeTimerRef.current);
      }
    };
  }, [checkNow]);

  return {
    ...state,
    checkNow,
    applyUpdate,
    dismissBanner,
  };
}
