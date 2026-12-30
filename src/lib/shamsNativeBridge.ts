import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export interface NativePermissionsStatus {
  notifications: boolean;
  overlay: boolean;
  batteryOptimization: boolean;
  serviceRunning: boolean;
  androidSdk: number;
}

interface ShamsNativePluginInterface {
  checkPermissionsStatus(): Promise<NativePermissionsStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  requestBatteryOptimizationExemption(): Promise<{ granted?: boolean; openedSettings?: boolean }>;
  startUnifiedService(): Promise<{ started: boolean }>;
  setOverlayJewelVisible(options: { visible: boolean }): Promise<{ visible: boolean }>;
  consumePendingJewelOpen(): Promise<{ shouldOpenMenu: boolean }>;
  addListener(
    eventName: 'jewelOpenMenu',
    listenerFunc: (data: { open?: boolean }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ShamsNative = registerPlugin<ShamsNativePluginInterface>('ShamsNative');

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

export function subscribeToNativeJewelEvents(onOpenMenu: () => void): () => void {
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
