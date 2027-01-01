import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLOUDFLARE_LIVE_URL,
  downloadAndInstallNativeApkUpdate,
  getNativeAppVersionInfo,
  isAndroidNativeApp,
  prefetchNativeApkUpdateSilently,
} from '../lib/shamsNativeBridge';
import { shouldDeferHeavyMedia } from '../lib/dataSaverPrefs';

declare const __ALSHAMS_BUILD_ID__: string | undefined;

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

export interface UpdateCheckResult {
  hasUpdate: boolean;
  status: AppUpdateStatus;
  currentVersion: string;
  latestVersion: string;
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

export interface AndroidOtaManifest {
  appId?: string;
  versionCode?: number;
  versionName?: string;
  downloadUrl?: string;
  releaseNotesAr?: string;
  updatedAt?: string;
}

interface WebBuildManifest {
  buildId: string;
  builtAt?: string;
}

const KNOWN_WEB_BUILD_KEY = 'alshams_known_ota_build_v1';
const REFRESH_FLASH_KEY = 'alshams_refresh_flash_v1';
const SILENT_CHECK_INTERVAL_MS = 15 * 60 * 1000;

const GITHUB_ANDROID_RELEASE_API =
  'https://api.github.com/repos/Toptube/alshams-craft-supabase/releases/tags/android-latest';
const ANDROID_APK_DIRECT_URL =
  'https://github.com/Toptube/alshams-craft-supabase/releases/download/android-latest/alshamsawya-latest.apk';
const ANDROID_OTA_LIVE_URL = `${CLOUDFLARE_LIVE_URL}/android-ota.json`;

function getCurrentWebBuildId(): string {
  try {
    if (typeof __ALSHAMS_BUILD_ID__ === 'string' && __ALSHAMS_BUILD_ID__.trim()) {
      return __ALSHAMS_BUILD_ID__.trim();
    }
  } catch {
    // ignore
  }
  return 'dev';
}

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

/**
 * Queries GitHub Releases `android-latest` first (CORS-friendly, updates immediately
 * the moment GitHub Actions publishes a new APK without any Cloudflare/git delay),
 * then falls back to Cloudflare/local android-ota.json if GitHub API is unreachable.
 */
async function fetchAndroidOtaFromGitHubRelease(): Promise<AndroidOtaManifest | null> {
  try {
    const res = await fetch(`${GITHUB_ANDROID_RELEASE_API}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) return null;
    const rel = (await res.json()) as {
      name?: string;
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    let versionCode = 0;
    let versionName = '';
    let updatedAt = typeof rel.published_at === 'string' ? rel.published_at : '';

    // 1. Parse embedded machine-readable OTA marker in release notes
    if (typeof rel.body === 'string') {
      const metaMatch = rel.body.match(/<!--\s*ALSHAMS_OTA:(\{[\s\S]*?\})\s*-->/);
      if (metaMatch) {
        try {
          const parsed = JSON.parse(metaMatch[1]) as {
            versionCode?: number;
            versionName?: string;
            updatedAt?: string;
          };
          if (Number(parsed.versionCode) > versionCode) {
            versionCode = Number(parsed.versionCode);
          }
          if (typeof parsed.versionName === 'string' && parsed.versionName.trim()) {
            versionName = parsed.versionName.trim();
          }
          if (typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()) {
            updatedAt = parsed.updatedAt.trim();
          }
        } catch {
          // ignore malformed metadata marker
        }
      }

      const buildMatch = rel.body.match(/Build\s+(\d+)/i);
      if (buildMatch && Number(buildMatch[1]) > versionCode) {
        versionCode = Number(buildMatch[1]);
      }
    }

    // 2. Also inspect versioned APK asset filenames (e.g., alshamsawya-v1.0.26-b26.apk)
    let directDownloadUrl = ANDROID_APK_DIRECT_URL;
    if (Array.isArray(rel.assets)) {
      for (const asset of rel.assets) {
        const assetName = String(asset?.name || '');
        if (assetName === 'alshamsawya-latest.apk' && asset?.browser_download_url) {
          directDownloadUrl = asset.browser_download_url;
        }
        const m = assetName.match(/^alshamsawya-v([0-9.]+)-b(\d+)\.apk$/i);
        if (m) {
          const code = Number(m[2]);
          if (code > versionCode) {
            versionCode = code;
            versionName = m[1];
          }
        }
      }
    }

    // 3. Fallback versionName from release title if still missing
    if (!versionName && typeof rel.name === 'string') {
      const titleMatch = rel.name.match(/v([0-9]+\.[0-9]+\.[0-9]+)/i);
      if (titleMatch) {
        versionName = titleMatch[1];
      }
    }

    if (versionCode > 0) {
      const resolvedName = versionName || `1.0.${versionCode}`;
      return {
        appId: 'com.alshams.craft',
        versionCode,
        versionName: resolvedName,
        downloadUrl: directDownloadUrl,
        releaseNotesAr: `الإصدار v${resolvedName} — تحديث مباشر لتطبيق الشمساوية بتحسينات الأداء والمزامنة.`,
        updatedAt,
      };
    }
  } catch {
    // fallback to Cloudflare/local android-ota.json
  }
  return null;
}

export async function fetchLatestAndroidOtaManifest(): Promise<AndroidOtaManifest | null> {
  const fromGitHub = await fetchAndroidOtaFromGitHubRelease();
  if (fromGitHub && typeof fromGitHub.versionCode === 'number' && fromGitHub.versionCode > 0) {
    return fromGitHub;
  }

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

async function fetchLatestWebBuildManifest(): Promise<WebBuildManifest | null> {
  try {
    const res = await fetch(`/web-version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('json')) return null;
    const data = (await res.json()) as Partial<WebBuildManifest>;
    if (data && typeof data.buildId === 'string' && data.buildId.trim()) {
      return {
        buildId: data.buildId.trim(),
        builtAt: typeof data.builtAt === 'string' ? data.builtAt : undefined,
      };
    }
  } catch {
    // ignore network/offline errors
  }
  return null;
}

function savePostReloadFlash(text: string): void {
  try {
    sessionStorage.setItem(
      REFRESH_FLASH_KEY,
      JSON.stringify({ text, ts: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

function consumePostReloadFlash(): string {
  try {
    const raw = sessionStorage.getItem(REFRESH_FLASH_KEY);
    if (!raw) return '';
    sessionStorage.removeItem(REFRESH_FLASH_KEY);
    const parsed = JSON.parse(raw) as { text?: string; ts?: number };
    if (
      parsed &&
      typeof parsed.text === 'string' &&
      parsed.text.trim() &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < 25000
    ) {
      return parsed.text.trim();
    }
  } catch {
    // ignore storage errors
  }
  return '';
}

/**
 * Cleanly clears stale asset/Service Worker caches (WITHOUT touching user login/localStorage)
 * and reloads the page fresh so the user NEVER stays stuck on stale cached bundles.
 */
async function performCleanWebOrSafariRefresh(flashMessage?: string): Promise<void> {
  if (flashMessage) {
    savePostReloadFlash(flashMessage);
  }

  try {
    (window as any).__alshamsUserApprovedReload = true;
    const triggerSw = (window as any)?.__alshamsTriggerSwUpdate;
    if (typeof triggerSw === 'function') {
      await Promise.race([
        Promise.resolve(triggerSw()),
        new Promise((resolve) => window.setTimeout(resolve, 1400)),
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
          .filter(
            (k) =>
              k.includes('workbox-precache') ||
              k.includes('alshams-code-chunks') ||
              k.includes('alshams-v2026')
          )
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
  const lastSilentCheckAtRef = useRef<number>(0);
  const stateRef = useRef<AppUpdateState>(state);
  stateRef.current = state;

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
    async (manual = false): Promise<UpdateCheckResult> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setState((prev) => ({
          ...prev,
          isOnline: false,
          status: 'offline',
        }));
        if (manual) {
          showEphemeralNotice('أنت تعمل أوفلاين حالياً — سيتم الفحص تلقائياً عند عودة الإنترنت.');
        }
        return { hasUpdate: false, status: 'offline', currentVersion: '', latestVersion: '' };
      }

      if (checkingRef.current) {
        return {
          hasUpdate: stateRef.current.hasUpdate,
          status: stateRef.current.status,
          currentVersion: stateRef.current.currentVersion,
          latestVersion: stateRef.current.latestVersion,
        };
      }

      checkingRef.current = true;
      lastSilentCheckAtRef.current = Date.now();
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
            const curVer = res?.currentVersion || '';
            const latVer = res?.version || '';
            if (nextStatus === 'ready' || nextStatus === 'available' || nextStatus === 'downloading') {
              setState((prev) => ({
                ...prev,
                hasUpdate: true,
                status: nextStatus as AppUpdateStatus,
                latestVersion: latVer || prev.latestVersion,
                currentVersion: curVer || prev.currentVersion,
                bannerDismissed: false,
              }));
              return {
                hasUpdate: true,
                status: nextStatus as AppUpdateStatus,
                currentVersion: curVer,
                latestVersion: latVer,
              };
            }
            setState((prev) => ({
              ...prev,
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: curVer || prev.currentVersion,
            }));
            return {
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: curVer,
              latestVersion: curVer,
            };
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
              const resolvedLatest = remote.versionName || `1.0.${targetCode}`;

              setState((prev) => ({
                ...prev,
                hasUpdate: true,
                status: alreadyPrefetched ? 'ready' : 'available',
                currentVersion: localInfo.versionName,
                latestVersion: resolvedLatest,
                latestVersionCode: targetCode,
                downloadUrl: targetUrl,
                releaseNotes:
                  remote.releaseNotesAr ||
                  `تحسينات في الأداء والاستقرار (الإصدار v${resolvedLatest}).`,
                bannerDismissed: false,
                prefetchedReady: alreadyPrefetched,
              }));

              // Quiet Google-Play-style background pre-download (never interrupts or flips page!)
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
              return {
                hasUpdate: true,
                status: alreadyPrefetched ? 'ready' : 'available',
                currentVersion: localInfo.versionName,
                latestVersion: resolvedLatest,
              };
            }
            setState((prev) => ({
              ...prev,
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: localInfo.versionName,
              latestVersion: remote.versionName || localInfo.versionName,
            }));
            return {
              hasUpdate: false,
              status: manual ? 'up_to_date' : 'idle',
              currentVersion: localInfo.versionName,
              latestVersion: remote.versionName || localInfo.versionName,
            };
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
            return {
              hasUpdate: hasNew,
              status: hasNew ? 'available' : manual ? 'up_to_date' : 'idle',
              currentVersion: '',
              latestVersion: remote.versionName || '',
            };
          }
        }

        // 3. Safari / iOS PWA & Web PWA (strictly silent check — NEVER reloads without user tap!)
        let hasWebUpdate = Boolean((window as any).__alshamsWebUpdatePending);

        if ('serviceWorker' in navigator) {
          try {
            const reg =
              ((window as any).__alshamsSwRegistration as ServiceWorkerRegistration | undefined) ||
              (await navigator.serviceWorker.getRegistration('/'));
            if (reg) {
              await reg.update().catch(() => {});
              if (reg.waiting) {
                hasWebUpdate = true;
              }
            }
          } catch {}
        }

        // Compare live deployed /web-version.json against the exact buildId bundled in this page
        const currentBuildId = getCurrentWebBuildId();
        if (currentBuildId !== 'dev') {
          const remoteWeb = await fetchLatestWebBuildManifest();
          if (remoteWeb && remoteWeb.buildId && remoteWeb.buildId !== currentBuildId) {
            hasWebUpdate = true;
          }
        }

        if (hasWebUpdate) {
          setState((prev) => ({
            ...prev,
            hasUpdate: true,
            status: 'available',
            releaseNotes:
              prev.releaseNotes ||
              'إصدار جديد متاح — اضغط «تحديث الآن» لتحديث المنظومة فوراً.',
            bannerDismissed: false,
          }));
          return {
            hasUpdate: true,
            status: 'available',
            currentVersion: '',
            latestVersion: '',
          };
        }

        setState((prev) => ({
          ...prev,
          hasUpdate: false,
          status: manual ? 'up_to_date' : 'idle',
        }));

        return {
          hasUpdate: false,
          status: manual ? 'up_to_date' : 'idle',
          currentVersion: '',
          latestVersion: '',
        };
      } catch {
        setState((prev) => ({
          ...prev,
          status: prev.hasUpdate ? prev.status : 'idle',
        }));
        return {
          hasUpdate: false,
          status: 'idle',
          currentVersion: '',
          latestVersion: '',
        };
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

    // 1. Electron Desktop: in-place update (same appId, no conflict)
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
      const targetUrl = state.downloadUrl || ANDROID_APK_DIRECT_URL;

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

    // 3. Safari / iOS / Web PWA: flush stale SW/caches & reload fresh bundle immediately
    showEphemeralNotice('جاري تحديث التطبيق لأحدث إصدار...');
    await performCleanWebOrSafariRefresh('تم تحديث التطبيق إلى أحدث إصدار بنجاح ✅');
  }, [platform, state.downloadUrl, state.latestVersionCode, state.prefetchedReady, state.status, showEphemeralNotice]);

  /**
   * Explicitly requested by the user tapping Refresh when already on the latest version:
   * genuinely reloads the page (busting stale asset caches while preserving auth session)
   * and shows a clean "أنت على آخر تحديث" confirmation right after reload.
   */
  const refreshCurrentPage = useCallback(
    async (versionLabel?: string) => {
      const flashMsg = versionLabel
        ? `أنت على آخر تحديث (v${versionLabel}) — تم تحديث الصفحة ✅`
        : 'أنت على آخر تحديث — تم تحديث الصفحة ✅';

      if (platform === 'web_pwa' || platform === 'ios_safari') {
        await performCleanWebOrSafariRefresh(flashMsg);
        return;
      }

      savePostReloadFlash(flashMsg);
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.includes('workbox') || k.includes('alshams-code-chunks'))
              .map((k) => caches.delete(k).catch(() => false))
          );
        }
      } catch {}
      window.location.reload();
    },
    [platform]
  );

  const dismissBanner = useCallback(() => {
    setState((prev) => ({ ...prev, bannerDismissed: true, noticeText: '' }));
  }, []);

  // Show post-reload confirmation flash (e.g., "أنت على آخر تحديث — تم تحديث الصفحة ✅")
  useEffect(() => {
    const flash = consumePostReloadFlash();
    if (flash) {
      showEphemeralNotice(flash, 4200);
    }
  }, [showEphemeralNotice]);

  // Track online/offline live + silent background update check on open & every 15 minutes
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
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSilentCheckAtRef.current >= SILENT_CHECK_INTERVAL_MS) {
        void checkNow(false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('alshams-web-update-available', onWebUpdateReady);
    document.addEventListener('visibilitychange', onVisibilityChange);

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

    // Gentle silent check on app open (3.5s after boot) + every 15 minutes (NEVER flips or reloads the page!)
    const bootTimer = window.setTimeout(() => {
      void checkNow(false);
    }, 3500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkNow(false);
      }
    }, SILENT_CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('alshams-web-update-available', onWebUpdateReady);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
    refreshCurrentPage,
    dismissBanner,
  };
}
