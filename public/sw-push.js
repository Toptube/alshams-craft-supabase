// Custom Push Notification, Strong Vibration, App Badge & Background Sync handler
// Loaded inside Workbox Service Worker via importScripts('/sw-push.js')

let swUnreadBadgeCount = 0;

function getVibrationPatternForKind(kind, customVibrate) {
  if (Array.isArray(customVibrate) && customVibrate.length > 0) return customVibrate;
  if (kind === 'order' || kind === 'new_order') {
    return [420, 120, 420, 120, 620, 140, 420];
  }
  if (kind === 'urgent' || kind === 'low_stock' || kind === 'deadline') {
    return [320, 110, 320, 110, 450];
  }
  return [260, 100, 260, 100, 340];
}

function updateAppBadge(count) {
  try {
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      if (count > 0) {
        self.navigator.setAppBadge(count).catch(() => {});
      } else if (typeof self.navigator.clearAppBadge === 'function') {
        self.navigator.clearAppBadge().catch(() => {});
      }
    }
  } catch {}
}

self.addEventListener('push', (event) => {
  let data = {
    title: 'منظومة الشمساوية 🔔',
    body: 'لديك تنبيه مهم جديد في ورشتك أو متجرك!',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'alshams-notification-' + Date.now(),
    url: '/',
    kind: 'urgent',
    requireInteraction: true,
    data: { url: '/', kind: 'urgent' },
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    }
  } catch (e) {
    if (event.data) {
      data.body = event.data.text();
    }
  }

  const kind = data.kind || (data.data && data.data.kind) || 'urgent';
  const targetUrl = (data.data && data.data.url) || data.url || '/';
  const vibratePattern = getVibrationPatternForKind(kind, data.vibrate);

  swUnreadBadgeCount = Math.min(99, swUnreadBadgeCount + 1);
  updateAppBadge(swUnreadBadgeCount);

  const options = {
    body: data.body,
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'ar',
    silent: false,
    vibrate: vibratePattern,
    tag: data.tag || 'alshams-alert-' + Date.now(),
    renotify: true,
    requireInteraction: data.requireInteraction !== false,
    timestamp: Date.now(),
    data: { ...(data.data || {}), url: targetUrl, kind },
    actions: [
      { action: 'open', title: kind === 'order' ? 'عرض الطلبية فوراً 🛍️' : 'فتح المنظومة' },
      { action: 'dismiss', title: 'إغلاق' },
    ],
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        clientList.forEach((client) => {
          try {
            client.postMessage({ type: 'PUSH_RECEIVED', payload: { ...data, kind, url: targetUrl } });
          } catch {}
        });
      }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  swUnreadBadgeCount = 0;
  updateAppBadge(0);

  if (event.action === 'dismiss') return;

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          try {
            client.postMessage({ type: 'NOTIFICATION_CLICKED', url: targetUrl });
          } catch {}
          if ('navigate' in client && targetUrl && targetUrl !== '/') {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'CLEAR_BADGE') {
    swUnreadBadgeCount = 0;
    updateAppBadge(0);
    return;
  }
  if (event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    const kind = (options && options.kind) || (options && options.data && options.data.kind) || 'urgent';
    const vibratePattern = getVibrationPatternForKind(kind, options && options.vibrate);
    swUnreadBadgeCount = Math.min(99, swUnreadBadgeCount + 1);
    updateAppBadge(swUnreadBadgeCount);
    self.registration.showNotification(title || 'منظومة الشمساوية 🔔', {
      body: (options && options.body) || 'تنبيه ورشة جديد',
      icon: (options && options.icon) || '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      silent: false,
      renotify: true,
      requireInteraction: (options && options.requireInteraction) !== false,
      tag: (options && options.tag) || 'artisan-local-alert-' + Date.now(),
      data: { ...((options && options.data) || {}), url: (options && options.data && options.data.url) || '/', kind },
      vibrate: vibratePattern,
    });
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'alshams-background-sync' || event.tag === 'sync-products') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        clientList.forEach((client) => {
          client.postMessage({ type: 'TRIGGER_OFFLINE_SYNC' });
        });
      })
    );
  }
});
