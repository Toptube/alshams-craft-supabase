import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export interface NativePermissionsStatus {
  notifications: boolean;
  microphone?: boolean;
  camera?: boolean;
  geolocation?: boolean;
  overlay: boolean;
  batteryOptimization: boolean;
  serviceRunning: boolean;
  overlayEnabled?: boolean;
  showInsideApp?: boolean;
  showOutsideApp?: boolean;
  androidSdk: number;
  manufacturer?: string;
  brand?: string;
  model?: string;
}

export type JewelNotificationCategory =
  | 'private_store'
  | 'public_market'
  | 'admin_messages'
  | 'family_messages'
  | 'general';

export interface JewelNotificationSummary {
  total: number;
  privateStore: number;
  publicMarket: number;
  adminMessages: number;
  familyMessages: number;
  general: number;
  latestTitle?: string;
  latestBody?: string;
  latestCategory?: JewelNotificationCategory;
}

interface ShamsNativePluginInterface {
  checkPermissionsStatus(): Promise<NativePermissionsStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  requestMicrophonePermission(): Promise<{ granted: boolean }>;
  requestCameraPermission(): Promise<{ granted: boolean }>;
  requestGeolocationPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  requestBatteryOptimizationExemption(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  openAppSettings(): Promise<{ opened?: boolean }>;
  openExternalAuthUrl(options: { url: string }): Promise<{ opened?: boolean }>;
  consumePendingAuthCallback(): Promise<{ url?: string }>;
  getAppVersionInfo(): Promise<{ packageName: string; versionCode: number; versionName: string }>;
  prefetchUpdateSilently(options: { url: string; versionCode?: number }): Promise<{ ready?: boolean }>;
  downloadAndInstallUpdate(options: { url: string; versionCode?: number }): Promise<{
    started?: boolean;
    needsInstallPermission?: boolean;
    error?: string;
  }>;
  startUnifiedService(): Promise<{ started: boolean }>;
  setOverlayJewelVisible(options: { visible: boolean }): Promise<{ visible: boolean }>;
  setJewelVisibilityMode(options: {
    showInsideApp: boolean;
    showOutsideApp: boolean;
  }): Promise<{ showInsideApp: boolean; showOutsideApp: boolean }>;
  notifyAppForegroundState(options: { inForeground: boolean }): Promise<{ inForeground: boolean }>;
  setJewelBadgeCount(options: { count: number }): Promise<{ count: number }>;
  setJewelNotificationSummary(options: JewelNotificationSummary): Promise<{ total: number }>;
  showNativeAlertNotification(options: {
    title: string;
    body?: string;
    targetAction?: string;
    kind?: 'order' | 'urgent' | 'message';
  }): Promise<{ posted?: boolean }>;
  consumePendingJewelOpen(): Promise<{ shouldOpenMenu: boolean; targetAction?: string }>;
  addListener(
    eventName: 'jewelOpenMenu',
    listenerFunc: (data: { open?: boolean; targetAction?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'oauthCallback',
    listenerFunc: (data: { url?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'apkUpdateProgress',
    listenerFunc: (data: { percent?: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ShamsNative = registerPlugin<ShamsNativePluginInterface>('ShamsNative');

export const OPEN_KEEP_ALIVE_GUIDE_EVENT = 'alshams_open_keep_alive_guide';
export const CLOUDFLARE_LIVE_URL = 'https://alshamsawya.egcraft.workers.dev';

export function openKeepAliveGuideModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_KEEP_ALIVE_GUIDE_EVENT));
}

export function isAndroidNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function getNativePermissionsStatus(): Promise<NativePermissionsStatus | null> {
  if (!isAndroidNativeApp()) return null;
  try {
    return await ShamsNative.checkPermissionsStatus();
  } catch {
    return null;
  }
}

export async function requestNativeNotifications(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestNotificationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestNativeMicrophone(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestMicrophonePermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestNativeCamera(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestCameraPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestNativeGeolocation(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestGeolocationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestNativeOverlay(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestOverlayPermission();
    return Boolean(res?.granted || res?.openedSettings);
  } catch {
    return false;
  }
}

export async function requestNativeBatteryExemption(): Promise<boolean> {
  if (!isAndroidNativeApp()) return true;
  try {
    const res = await ShamsNative.requestBatteryOptimizationExemption();
    return Boolean(res?.granted || res?.openedSettings);
  } catch {
    return false;
  }
}

export async function openNativeAppSettings(): Promise<boolean> {
  if (!isAndroidNativeApp()) return false;
  try {
    const res = await ShamsNative.openAppSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openNativeExternalUrl(url: string): Promise<boolean> {
  if (!url) return false;
  if (isAndroidNativeApp()) {
    try {
      const res = await ShamsNative.openExternalAuthUrl({ url });
      if (res?.opened) return true;
    } catch {
      // Fallback for older APK builds
    }
  }
  try {
    window.open(url, '_system');
    return true;
  } catch {
    return false;
  }
}

export interface NativeAppVersionInfo {
  packageName: string;
  versionCode: number;
  versionName: string;
}

export async function getNativeAppVersionInfo(): Promise<NativeAppVersionInfo | null> {
  if (!isAndroidNativeApp()) return null;
  try {
    const res = await ShamsNative.getAppVersionInfo();
    if (res && typeof res.versionCode === 'number') {
      return res;
    }
    return null;
  } catch {
    return null;
  }
}

export async function consumePendingNativeAuthCallback(): Promise<string> {
  if (!isAndroidNativeApp()) return '';
  try {
    const res = await ShamsNative.consumePendingAuthCallback();
    return typeof res?.url === 'string' ? res.url : '';
  } catch {
    return '';
  }
}

export function subscribeToNativeAuthCallback(onCallbackUrl: (url: string) => void): () => void {
  if (!isAndroidNativeApp()) return () => {};
  let active = true;
  let handle: { remove: () => Promise<void> } | null = null;
  ShamsNative.addListener('oauthCallback', (data) => {
    if (active && typeof data?.url === 'string' && data.url) {
      onCallbackUrl(data.url);
    }
  })
    .then((h) => {
      if (active) handle = h;
      else void h.remove();
    })
    .catch(() => {});
  return () => {
    active = false;
    if (handle) void handle.remove();
  };
}

export async function prefetchNativeApkUpdateSilently(
  url: string,
  versionCode?: number
): Promise<boolean> {
  if (!isAndroidNativeApp() || !url) return false;
  try {
    const res = await ShamsNative.prefetchUpdateSilently({ url, versionCode });
    return Boolean(res?.ready);
  } catch {
    return false;
  }
}

export async function downloadAndInstallNativeApkUpdate(
  url: string,
  onProgress?: (percent: number) => void,
  versionCode?: number
): Promise<{ started: boolean; needsInstallPermission?: boolean; fallbackExternal?: boolean }> {
  if (!isAndroidNativeApp() || !url) return { started: false };
  let progressHandle: { remove: () => Promise<void> } | null = null;
  try {
    if (onProgress) {
      progressHandle = await ShamsNative.addListener('apkUpdateProgress', (data) => {
        if (typeof data?.percent === 'number') {
          onProgress(data.percent);
        }
      });
    }
    const res = await ShamsNative.downloadAndInstallUpdate({ url, versionCode });
    if (res?.needsInstallPermission) {
      return { started: false, needsInstallPermission: true };
    }
    if (res?.started) {
      return { started: true };
    }
    // Fallback on older APK builds where downloadAndInstallUpdate isn't compiled in yet
    const opened = await openNativeExternalUrl(url);
    return { started: opened, fallbackExternal: true };
  } catch {
    const opened = await openNativeExternalUrl(url);
    return { started: opened, fallbackExternal: true };
  } finally {
    if (progressHandle) {
      void progressHandle.remove().catch(() => {});
    }
  }
}

export async function ensureUnifiedNativeService(): Promise<boolean> {
  if (!isAndroidNativeApp()) return false;
  try {
    const res = await ShamsNative.startUnifiedService();
    return Boolean(res?.started);
  } catch {
    return false;
  }
}

export async function setNativeOverlayVisible(visible: boolean): Promise<void> {
  if (!isAndroidNativeApp()) return;
  try {
    await ShamsNative.setOverlayJewelVisible({ visible });
  } catch {
    // ignore on unsupported devices
  }
}

export async function setNativeJewelVisibilityMode(options: {
  showInsideApp: boolean;
  showOutsideApp: boolean;
}): Promise<void> {
  if (!isAndroidNativeApp()) return;
  try {
    await ShamsNative.setJewelVisibilityMode({
      showInsideApp: Boolean(options.showInsideApp),
      showOutsideApp: Boolean(options.showOutsideApp),
    });
  } catch {
    try {
      await ShamsNative.setOverlayJewelVisible({ visible: Boolean(options.showOutsideApp) });
    } catch {
      // ignore
    }
  }
}

export async function notifyNativeAppForeground(inForeground: boolean): Promise<void> {
  if (!isAndroidNativeApp()) return;
  try {
    await ShamsNative.notifyAppForegroundState({ inForeground: Boolean(inForeground) });
  } catch {
    // ignore on older APK builds
  }
}

export async function setNativeJewelBadge(count: number): Promise<void> {
  if (!isAndroidNativeApp()) return;
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  try {
    await ShamsNative.setJewelBadgeCount({ count: safeCount });
  } catch {
    // ignore on unsupported devices or older APK builds
  }
}

export async function setNativeJewelSummary(summary: JewelNotificationSummary): Promise<void> {
  if (!isAndroidNativeApp()) return;
  const safeInt = (v: number | undefined) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  const normalized: JewelNotificationSummary = {
    total: safeInt(summary.total),
    privateStore: safeInt(summary.privateStore),
    publicMarket: safeInt(summary.publicMarket),
    adminMessages: safeInt(summary.adminMessages),
    familyMessages: safeInt(summary.familyMessages),
    general: safeInt(summary.general),
    latestTitle: (summary.latestTitle || '').slice(0, 120),
    latestBody: (summary.latestBody || '').slice(0, 220),
    latestCategory: summary.latestCategory || 'general',
  };
  try {
    await ShamsNative.setJewelNotificationSummary(normalized);
  } catch {
    await setNativeJewelBadge(normalized.total);
  }
}

export async function showNativeAndroidAlertNotification(options: {
  title: string;
  body?: string;
  targetAction?: string;
  kind?: 'order' | 'urgent' | 'message';
}): Promise<boolean> {
  if (!isAndroidNativeApp() || !options?.title) return false;
  try {
    const res = await ShamsNative.showNativeAlertNotification({
      title: options.title.slice(0, 140),
      body: (options.body || 'إشعار جديد من منظومة الشمساوية').slice(0, 280),
      targetAction: options.targetAction || 'notifications',
      kind: options.kind || 'urgent',
    });
    return Boolean(res?.posted);
  } catch {
    return false;
  }
}

export function subscribeToNativeJewelEvents(
  onOpenMenu: (targetAction?: string) => void,
  onAppResume?: () => void
): () => void {
  if (!isAndroidNativeApp()) return () => {};

  let active = true;
  let pluginHandle: { remove: () => Promise<void> } | null = null;
  let appStateHandle: { remove: () => Promise<void> } | null = null;

  const checkPending = async () => {
    try {
      const res = await ShamsNative.consumePendingJewelOpen();
      if (active && res?.shouldOpenMenu) {
        onOpenMenu(res.targetAction);
      }
    } catch {
      // ignore
    }
  };

  void checkPending();
  void notifyNativeAppForeground(true);

  ShamsNative.addListener('jewelOpenMenu', (data) => {
    if (active && data?.open !== false) {
      onOpenMenu(data?.targetAction);
    }
  })
    .then((handle) => {
      if (active) pluginHandle = handle;
      else void handle.remove();
    })
    .catch(() => {});

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!active) return;
    void notifyNativeAppForeground(isActive);
    if (isActive) {
      void checkPending();
      onAppResume?.();
    }
  })
    .then((handle) => {
      if (active) appStateHandle = handle;
      else void handle.remove();
    })
    .catch(() => {});

  return () => {
    active = false;
    if (pluginHandle) void pluginHandle.remove();
    if (appStateHandle) void appStateHandle.remove();
  };
}
