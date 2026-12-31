import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export interface NativePermissionsStatus {
  notifications: boolean;
  overlay: boolean;
  batteryOptimization: boolean;
  serviceRunning: boolean;
  overlayEnabled?: boolean;
  androidSdk: number;
  manufacturer?: string;
  brand?: string;
  model?: string;
}

interface ShamsNativePluginInterface {
  checkPermissionsStatus(): Promise<NativePermissionsStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  requestBatteryOptimizationExemption(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  openAppSettings(): Promise<{ opened?: boolean }>;
  startUnifiedService(): Promise<{ started: boolean }>;
  setOverlayJewelVisible(options: { visible: boolean }): Promise<{ visible: boolean }>;
  setJewelBadgeCount(options: { count: number }): Promise<{ count: number }>;
  consumePendingJewelOpen(): Promise<{ shouldOpenMenu: boolean }>;
  addListener(
    eventName: 'jewelOpenMenu',
    listenerFunc: (data: { open?: boolean }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ShamsNative = registerPlugin<ShamsNativePluginInterface>('ShamsNative');

export const OPEN_KEEP_ALIVE_GUIDE_EVENT = 'alshams_open_keep_alive_guide';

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

export async function setNativeJewelBadge(count: number): Promise<void> {
  if (!isAndroidNativeApp()) return;
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  try {
    await ShamsNative.setJewelBadgeCount({ count: safeCount });
  } catch {
    // ignore on unsupported devices or older APK builds
  }
}

export function subscribeToNativeJewelEvents(
  onOpenMenu: () => void,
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
        onOpenMenu();
      }
    } catch {
      // ignore
    }
  };

  void checkPending();

  ShamsNative.addListener('jewelOpenMenu', (data) => {
    if (active && data?.open !== false) {
      onOpenMenu();
    }
  })
    .then((handle) => {
      if (active) pluginHandle = handle;
      else void handle.remove();
    })
    .catch(() => {});

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (active && isActive) {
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
