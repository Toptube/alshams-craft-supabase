// Helper for Web Push, Service Worker & Browser Permissions in Al-Shams Craft ERP
// منظومة الأذونات والتشغيل في الخلفية وإشعارات الورشة الدائمة

import { tenantStorage } from '../db/dexieDB';
import {
  playNewOrderAlarmSound,
  playUrgentNotificationSound,
  triggerStrongVibration,
  unlockAudioEngine,
} from './sounds';
import {
  isAndroidNativeApp,
  showNativeAndroidAlertNotification,
} from './shamsNativeBridge';

export interface BrowserPermissionsState {
  notifications: PermissionState | 'unsupported';
  microphone: PermissionState | 'unsupported';
  camera: PermissionState | 'unsupported';
  geolocation: PermissionState | 'unsupported';
  persistentStorage: boolean;
}

export interface SavedWorkshopGeo {
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface OneTapPermissionsResult {
  notifications: boolean;
  webPush: boolean;
  persistentStorage: boolean;
  geolocation: boolean;
  coords: { lat: number; lng: number } | null;
}

const GEO_STORAGE_KEY = 'alshams_workshop_geo_v1';

let swLookupPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function saveWorkshopGeolocation(coords: { lat: number; lng: number }): void {
  try {
    const payload: SavedWorkshopGeo = {
      lat: coords.lat,
      lng: coords.lng,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

export function getSavedWorkshopGeolocation(): SavedWorkshopGeo | null {
  try {
    const raw = localStorage.getItem(GEO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
      return parsed as SavedWorkshopGeo;
    }
  } catch {}
  return null;
}

/**
 * الحصول على تسجيل Service Worker النشط (يُدار بصورة موحدة عبر VitePWA)
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  if (swLookupPromise) {
    return swLookupPromise;
  }

  swLookupPromise = (async () => {
    try {
      const existing = await navigator.serviceWorker.getRegistration('/');
      if (existing) {
        return existing;
      }

      // Allow virtual:pwa-register (initialized in main.tsx) to finish registering
      const ready = await Promise.race<ServiceWorkerRegistration | null>([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
      if (ready) {
        return ready;
      }

      const afterWait = await navigator.serviceWorker.getRegistration('/');
      if (afterWait) {
        return afterWait;
      }

      const swUrl = import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/sw.js';
      const reg = await navigator.serviceWorker.register(swUrl, {
        scope: '/',
        type: 'classic',
      });
      return reg;
    } catch (err) {
      console.warn('[Al-Shams SW] Service Worker lookup/registration notice:', err);
      return null;
    } finally {
      swLookupPromise = null;
    }
  })();

  return swLookupPromise;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export interface PushSubscriptionIdentity {
  workshopId?: string;
  email?: string;
  isSuperAdmin?: boolean;
}

/**
 * الاشتراك في إشعارات الخلفية الفعلية (VAPID Web Push) ليصل صوت الإشعار حتى مع إغلاق المتصفح
 */
export async function subscribeToWebPush(identity: PushSubscriptionIdentity): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    const reg = (await registerServiceWorker()) || (await navigator.serviceWorker.ready);
    if (!reg || !reg.pushManager) return false;

    const keyRes = await fetch('/api/push/vapid-public-key');
    if (!keyRes.ok) return false;
    const { publicKey } = await keyRes.json();
    if (!publicKey) return false;

    const expectedKeyBytes = urlBase64ToUint8Array(publicKey);
    let sub = await reg.pushManager.getSubscription();

    // If an old subscription exists with a stale VAPID key, rotate it cleanly
    if (sub) {
      try {
        const existingKeyBuf = sub.options?.applicationServerKey;
        if (existingKeyBuf) {
          const existingBytes = new Uint8Array(existingKeyBuf);
          if (!arraysEqual(existingBytes, expectedKeyBytes)) {
            await sub.unsubscribe().catch(() => {});
            sub = null;
          }
        }
      } catch {}
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKeyBytes as BufferSource,
      });
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        workshopId: identity.workshopId || '',
        email: identity.email || '',
        isSuperAdmin: Boolean(identity.isSuperAdmin),
      }),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Al-Shams Push] Web Push subscription skipped/failed:', err);
    return false;
  }
}

/**
 * إلغاء ربط اشتراك Push الحالي عند تسجيل الخروج
 */
export async function unsubscribeFromWebPush(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {}
}

/**
 * إرسال إشعار تجريبي فعلي عبر خادم Web Push للتأكد من عمل الصوت والاهتزاز في الخلفية
 */
export async function sendServerTestPush(identity: PushSubscriptionIdentity): Promise<boolean> {
  try {
    await subscribeToWebPush(identity);
    let endpoint = '';
    try {
      const reg = (await navigator.serviceWorker.getRegistration('/')) || (await navigator.serviceWorker.ready);
      const sub = await reg?.pushManager?.getSubscription();
      endpoint = sub?.endpoint || '';
    } catch {}

    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workshopId: identity.workshopId || '',
        email: identity.email || '',
        isSuperAdmin: Boolean(identity.isSuperAdmin),
        endpoint,
      }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.sent && data.sent > 0);
  } catch {
    return false;
  }
}

/**
 * إرسال إشعار سحابي فوري للخلفية لصاحب متجر أو ورشة (يعمل حتى لو جهازه مقفول)
 */
export async function triggerCloudPushForWorkshop(params: {
  workshopId?: string;
  email?: string;
  title: string;
  body: string;
  url?: string;
  kind?: 'order' | 'urgent' | 'message';
  tag?: string;
  notifySuperAdmin?: boolean;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/push/notify-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workshopId: params.workshopId || '',
        email: params.email || '',
        title: params.title,
        body: params.body,
        url: params.url || '/#orders',
        kind: params.kind || 'order',
        tag: params.tag || `shams-${params.kind || 'order'}-${Date.now()}`,
        notifySuperAdmin: Boolean(params.notifySuperAdmin),
      }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

/**
 * التحقق من حالة أذونات المتصفح الحالية
 */
export async function checkBrowserPermissions(): Promise<BrowserPermissionsState> {
  const result: BrowserPermissionsState = {
    notifications: 'unsupported',
    microphone: 'unsupported',
    camera: 'unsupported',
    geolocation: 'unsupported',
    persistentStorage: false,
  };

  if (typeof window === 'undefined') return result;

  // 1. Notifications
  if ('Notification' in window) {
    const perm = Notification.permission;
    result.notifications = perm === 'default' ? 'prompt' : perm;
  }

  // 2. Microphone, Camera & Geolocation via Permissions API
  if (navigator.permissions && navigator.permissions.query) {
    try {
      const micStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      result.microphone = micStatus.state;
    } catch {}

    try {
      const camStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
      result.camera = camStatus.state;
    } catch {}

    try {
      const geoStatus = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      result.geolocation = geoStatus.state;
    } catch {}
  }

  if (result.geolocation !== 'granted' && getSavedWorkshopGeolocation()) {
    result.geolocation = 'granted';
  }

  // 3. Internal Offline Storage (Persistent Storage + verified LocalStorage/IndexedDB)
  let persisted = false;
  if (typeof window !== 'undefined' && (window as any)?.alshamsDesktop?.isDesktop === true) {
    persisted = true;
  }
  if (!persisted && navigator.storage && navigator.storage.persisted) {
    try {
      persisted = await navigator.storage.persisted();
    } catch {
      persisted = false;
    }
  }
  if (!persisted) {
    try {
      if (localStorage.getItem('alshams_internal_storage_enabled_v1') === 'true') {
        const probeKey = '__alshams_storage_probe__';
        localStorage.setItem(probeKey, '1');
        localStorage.removeItem(probeKey);
        persisted = true;
      }
    } catch {
      persisted = false;
    }
  }
  result.persistentStorage = persisted;

  return result;
}

/**
 * طلب إذن الإشعارات من المستخدم
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if ('serviceWorker' in navigator) {
    registerServiceWorker().catch(() => {});
  }

  try {
    let perm: NotificationPermission = 'denied';
    try {
      const p = Notification.requestPermission();
      if (p && typeof p.then === 'function') {
        perm = await p;
      }
    } catch {
      perm = await new Promise((resolve) => {
        Notification.requestPermission((res) => resolve(res));
      });
    }

    if (perm === 'granted') {
      try {
        localStorage.setItem('alshams_notifications_granted', 'true');
      } catch {}
      return true;
    }
    return false;
  } catch (e) {
    console.warn('Error requesting notification permission:', e);
    return false;
  }
}

/**
 * طلب إذن الميكروفون (للمستشار الصوتي صقر وشموسة)
 */
export async function requestMicrophonePermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch (err) {
    console.warn('Microphone permission denied:', err);
    return false;
  }
}

/**
 * طلب إذن الكاميرا (لمسح أكواد QR وفحص المشغولات)
 */
export async function requestCameraPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch (err) {
    console.warn('Camera permission denied:', err);
    return false;
  }
}

/**
 * طلب إذن الموقع الجغرافي (لتحديد نطاق الورشة واحتساب الشحن التلقائي)
 * مع محاولة بديلة سريعة في حالة التواجد داخل مبنى مغلق
 */
export async function requestGeolocationPermission(): Promise<{ lat: number; lng: number } | null> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return null;
  }

  const getPosition = (highAccuracy: boolean, timeout: number) =>
    new Promise<{ lat: number; lng: number } | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          saveWorkshopGeolocation(coords);
          resolve(coords);
        },
        () => resolve(null),
        { timeout, enableHighAccuracy: highAccuracy, maximumAge: 60_000 }
      );
    });

  const fastFix = await getPosition(false, 7000);
  if (fastFix) return fastFix;

  return getPosition(true, 10000);
}

/**
 * فحص مساحة التخزين الداخلي المتاحة بالميجابايت (إن دعمها الجهاز)
 */
export async function getInternalStorageQuotaSummary(): Promise<{
  usageMb: number;
  quotaMb: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    const usageMb = Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10;
    const quotaMb = Math.round((est.quota || 0) / (1024 * 1024));
    if (quotaMb > 0) {
      return { usageMb, quotaMb };
    }
    return null;
  } catch {
    return null;
  }
}

async function verifyIndexedDbWritable(): Promise<boolean> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const req = window.indexedDB.open('alshams_storage_health_check', 1);
      req.onerror = () => resolve(false);
      req.onsuccess = () => {
        try {
          req.result.close();
        } catch {}
        resolve(true);
      };
      req.onupgradeneeded = () => {
        // DB created successfully
      };
    } catch {
      resolve(false);
    }
  });
}

/**
 * تفعيل التخزين الداخلي الدائم (Persistent Storage + فحص فعلي لـ LocalStorage و IndexedDB)
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  let osPersisted = false;
  if (navigator.storage?.persist) {
    try {
      osPersisted = await navigator.storage.persist();
    } catch {
      osPersisted = false;
    }
  }

  let localWritable = false;
  try {
    const probeKey = '__alshams_storage_verify__';
    localStorage.setItem(probeKey, String(Date.now()));
    const readBack = localStorage.getItem(probeKey);
    localStorage.removeItem(probeKey);
    localWritable = Boolean(readBack);
  } catch {
    localWritable = false;
  }

  const idbWritable = await verifyIndexedDbWritable();

  if (osPersisted || localWritable || idbWritable) {
    try {
      localStorage.setItem('alshams_internal_storage_enabled_v1', 'true');
    } catch {}
    return true;
  }

  return false;
}

/**
 * تفعيل كل الصلاحيات الأساسية بضغطة واحدة (بدون إرهاق المستخدم بتكرار الضغط)
 * يفعّل: الصوت القوي + إشعارات الخلفية السحابية + التخزين الدائم + الموقع الجغرافي
 */
export async function enableAllWorkshopPermissionsOneTap(
  identity: PushSubscriptionIdentity
): Promise<OneTapPermissionsResult> {
  // 1. Unlock mobile audio immediately inside user gesture
  unlockAudioEngine();
  await registerServiceWorker().catch(() => null);

  // 2. Request browser Notification permission + register Cloud Web Push
  const notifGranted = await requestNotificationPermission();
  let webPush = false;
  if (notifGranted) {
    webPush = await subscribeToWebPush(identity).catch(() => false);
  }

  // 3. Silently lock persistent storage (never shows annoying popup)
  const persistentStorage = await requestPersistentStorage().catch(() => false);

  // 4. Request & persist workshop geolocation (unblocked by Permissions-Policy)
  const coords = await requestGeolocationPermission().catch(() => null);

  return {
    notifications: notifGranted,
    webPush,
    persistentStorage,
    geolocation: Boolean(coords),
    coords,
  };
}

/**
 * إرسال إشعار فوري للمستخدم (صوت عالٍ + اهتزاز قوي + شارة أيقونة + إشعار نظام)
 */
export async function dispatchArtisanNotification(
  title: string,
  options?: {
    body?: string;
    icon?: string;
    tag?: string;
    url?: string;
    kind?: 'order' | 'urgent' | 'message';
    skipLocalSound?: boolean;
  }
): Promise<void> {
  if (typeof window === 'undefined') return;

  const kind = options?.kind || 'urgent';

  // Loud audio + strong vibration inside app
  if (!options?.skipLocalSound) {
    if (kind === 'order') {
      playNewOrderAlarmSound();
    } else {
      playUrgentNotificationSound();
      triggerStrongVibration(kind === 'message' ? 'message' : 'urgent');
    }
  }

  // Update Home Screen App Icon Badge if supported
  try {
    const navAny = navigator as Navigator & { setAppBadge?: (count?: number) => Promise<void> };
    if (typeof navAny.setAppBadge === 'function') {
      navAny.setAppBadge(1).catch(() => {});
    }
  } catch {}

  // On Android Native APK: post directly via native high-importance sound channel in Android top notification shade
  if (isAndroidNativeApp()) {
    const targetAction =
      kind === 'order' || options?.url === '/#orders'
        ? 'store_orders'
        : options?.url === '/#messages'
        ? 'admin_messages'
        : 'notifications';
    await showNativeAndroidAlertNotification({
      title,
      body: options?.body || 'تنبيه جديد من منظومة الشمساوية',
      targetAction,
      kind,
    });
    return;
  }

  if (!('Notification' in window)) return;

  if (Notification.permission !== 'granted') {
    return;
  }

  const iconUrl = options?.icon || '/pwa-192x192.png';
  const targetUrl = options?.url || '/';
  const vibratePattern =
    kind === 'order' ? [420, 120, 420, 120, 620, 140, 420] : [280, 100, 280];

  try {
    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration('/')) || (await navigator.serviceWorker.ready);
      if (reg && reg.showNotification) {
        const notifOpts: NotificationOptions & Record<string, any> = {
          body: options?.body || 'تنبيه جديد من منظومة الشمساوية',
          icon: iconUrl,
          badge: '/pwa-192x192.png',
          dir: 'rtl',
          lang: 'ar',
          silent: false,
          renotify: true,
          requireInteraction: kind === 'order',
          vibrate: vibratePattern,
          tag: options?.tag || `artisan-${kind}`,
          data: { url: targetUrl, kind },
        };
        await reg.showNotification(title, notifOpts);
        return;
      }
    }

    new Notification(title, {
      body: options?.body,
      icon: iconUrl,
      dir: 'rtl',
      lang: 'ar',
      silent: false,
      tag: options?.tag,
    });
  } catch (e) {
    console.warn('Could not dispatch browser notification:', e);
  }
}

/**
 * 1. إشعار طلبية جديدة في المتجر أو سوق الشمساوية (صوت أوردر عالٍ + اهتزاز ثلاثي قوي)
 */
export async function notifyNewOrder(orderNumber: string, customerName: string, totalAmount: number): Promise<void> {
  await dispatchArtisanNotification(`🛍️ أوردر جديد (#${orderNumber})!`, {
    body: `قام العميل ${customerName} بتأكيد طلب جديد بقيمة ${totalAmount.toLocaleString()} ج.م — افتح الآن لتجهيز الأوردر.`,
    tag: `order-${orderNumber}`,
    url: '/#orders',
    kind: 'order',
  });
}

/**
 * 2. إشعار رسالة جديدة أو استفسار عميل
 */
export async function notifyNewMessage(senderName: string, messagePreview: string): Promise<void> {
  await dispatchArtisanNotification(`✉️ رسالة جديدة من ${senderName}`, {
    body: messagePreview.length > 80 ? `${messagePreview.slice(0, 80)}...` : messagePreview,
    tag: `msg-${Date.now()}`,
    url: '/#messages',
    kind: 'message',
  });
}

/**
 * 3. تنبيه شموسة الاستباقي بمواعيد تسليم المشغولات (قبل الموعد بـ 24 ساعة)
 */
export async function notifyDeliveryDeadline(orderNumber: string, productName: string, hoursLeft: number = 24): Promise<void> {
  await dispatchArtisanNotification(`⏳ موعد تسليم يقترب: #${orderNumber}`, {
    body: `تذكير شموسة: متبقي ${hoursLeft} ساعة على موعد تسليم المشغولة "${productName}". هل انتهيت من التغليف؟`,
    tag: `delivery-${orderNumber}`,
    url: '/#orders',
    kind: 'urgent',
  });
}

/**
 * 4. تنبيه هبوط رصيد خامة تحت حد الأمان
 */
export async function notifyLowStock(materialName: string, currentAmount: number, unit: string): Promise<void> {
  await dispatchArtisanNotification(`⚠️ انخفاض رصيد خامة: ${materialName}`, {
    body: `الرصيد المتبقي في الورشة ${currentAmount} ${unit} فقط، وهو أقل من حد الأمان. يرجى تدبير كميات جديدة.`,
    tag: `low-stock-${materialName}`,
    url: '/#inventory',
    kind: 'urgent',
  });
}

/**
 * 5. تنبيه دوري بصيانة ماكينات ومعدات الورشة (يسبق الموعد بـ 3 أيام)
 */
export async function notifyToolMaintenance(toolName: string, daysLeft: number): Promise<void> {
  const daysText = daysLeft === 0 ? 'مستحق اليوم!' : daysLeft === 1 ? 'خلال يوم واحد' : daysLeft === 2 ? 'خلال يومين' : 'خلال 3 أيام';
  await dispatchArtisanNotification(`🛠️ تذكير صيانة ورشة: ${toolName}`, {
    body: `موعد صيانة وتزييت "${toolName}" ${daysText}. حافظ على كفاءة معداتك لتفادي تعطل خط الإنتاج.`,
    tag: `maint-${toolName}`,
    url: '/#fixed-assets',
    kind: 'urgent',
  });
}

/**
 * فحص أصول ومعدات الورشة وإرسال تنبيهات الصيانة الاستباقية للقطع المستحقة خلال 3 أيام
 */
export async function checkAndDispatchEquipmentMaintenanceAlerts(tenantId: string): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const canWebNotify = 'Notification' in window && Notification.permission === 'granted';
  if (!isAndroidNativeApp() && !canWebNotify) return 0;

  try {
    const assets = await tenantStorage.getFixedAssets(tenantId);
    if (!assets || assets.length === 0) return 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().split('T')[0];

    let alertsCount = 0;

    for (const asset of assets) {
      if (!asset.nextMaintenanceDate && !asset.lastMaintenanceDate) continue;

      const nextDateStr = asset.nextMaintenanceDate || asset.lastMaintenanceDate;
      if (!nextDateStr) continue;

      const nextDate = new Date(nextDateStr);
      nextDate.setHours(0, 0, 0, 0);

      const diffTime = nextDate.getTime() - today.getTime();
      const daysUntil = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysUntil >= 0 && daysUntil <= 3) {
        const alertKey = `alshams_maint_alert_${asset.id}_${todayStr}`;
        if (!localStorage.getItem(alertKey)) {
          await notifyToolMaintenance(asset.assetName, daysUntil);
          localStorage.setItem(alertKey, 'sent');
          alertsCount++;
        }
      }
    }

    return alertsCount;
  } catch (err) {
    console.warn('Failed to check equipment maintenance alerts:', err);
    return 0;
  }
}
