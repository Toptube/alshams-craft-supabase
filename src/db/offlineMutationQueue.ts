/**
 * طابور العمليات غير المتصلة (Offline Mutation Queue) لمنظومة الشمساوية
 *
 * يقوم بحفظ كافة عمليات الإضافة والتعديل والنشر محلياً (localStorage & IndexedDB)
 * عند انقطاع الإنترنت أو بطء الشبكة، وتفريغها تلقائياً ورفعها لسحابة Supabase
 * فور عودة الاتصال أو من خلال Service Worker Background Sync.
 */

import { supabase } from '../lib/supabase';
import { getCachedCurrentWorkshopId, getCurrentWorkshopId } from './workshopIdResolver';

export interface OfflineMutation {
  id: string;
  workshopId: string;
  ownerUserId?: string;
  type:
    | 'store_config_save'
    | 'marketplace_publish'
    | 'product_upsert'
    | 'order_create'
    | 'workshop_update'
    | 'workshop_order_upsert'
    | 'unit_upsert'
    | 'material_upsert'
    | 'customer_upsert'
    | 'supplier_upsert'
    | 'employee_upsert'
    | 'work_order_upsert'
    | 'supplier_invoice_upsert'
    | 'expense_upsert'
    | 'safe_transaction_upsert';
  payload: any;
  queuedAt: number;
  retryCount: number;
}

const STORAGE_KEY_PREFIX = 'alshams_offline_mutations_v2';
export const OFFLINE_QUEUE_EVENT = 'alshams:offline-queue-changed';
export const OFFLINE_SYNC_STATUS_EVENT = 'alshams:offline-sync-status';

let cachedActiveUserId: string | null = null;

function resolveActiveUserScope(): string {
  if (cachedActiveUserId) return cachedActiveUserId;
  if (typeof window === 'undefined') return 'anon';
  try {
    const rawProf = localStorage.getItem('alshams_profile');
    if (rawProf) {
      const p = JSON.parse(rawProf);
      const uid = p?.uid || p?.owner_uid || p?.userId || p?.authUid;
      if (uid && typeof uid === 'string') return uid;
    }
  } catch {}
  return 'anon';
}

function getScopedStorageKey(userScope?: string): string {
  const scope = userScope || resolveActiveUserScope();
  return `${STORAGE_KEY_PREFIX}:${scope}`;
}

function isValidCloudWorkshopId(workshopId?: string): boolean {
  return Boolean(
    workshopId &&
      workshopId !== 'default' &&
      workshopId !== 'central' &&
      workshopId !== 'workshop_demo' &&
      workshopId !== '00000000-0000-0000-0000-000000000000'
  );
}

function readQueue(userScope?: string): OfflineMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getScopedStorageKey(userScope));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: OfflineMutation[], userScope?: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getScopedStorageKey(userScope), JSON.stringify(queue));
    window.dispatchEvent(
      new CustomEvent(OFFLINE_QUEUE_EVENT, {
        detail: { pendingCount: queue.length },
      })
    );
  } catch (e) {
    console.warn('[Offline Queue] write error:', e);
  }
}

/**
 * إضافة عملية للطابور المحلي فورياً (معزولة حسب المستخدم النشط لمنع تداخل الحسابات على الأجهزة المشتركة)
 */
export function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, 'id' | 'queuedAt' | 'retryCount'>
): OfflineMutation {
  const scope = mutation.ownerUserId || resolveActiveUserScope();
  const queue = readQueue(scope);
  const normalizedWid =
    mutation.type === 'order_create'
      ? mutation.workshopId
      : getCachedCurrentWorkshopId(mutation.workshopId) || mutation.workshopId;
  const normalizedPayload =
    mutation.type !== 'order_create' && mutation.payload && typeof mutation.payload === 'object'
      ? {
          ...mutation.payload,
          ...(mutation.payload.workshop_id ? { workshop_id: normalizedWid } : {}),
          ...(mutation.payload.workshopId ? { workshopId: normalizedWid } : {}),
        }
      : mutation.payload;
  const newMutation: OfflineMutation = {
    ...mutation,
    workshopId: normalizedWid,
    payload: normalizedPayload,
    ownerUserId: scope !== 'anon' ? scope : mutation.ownerUserId,
    id: `mut_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    queuedAt: Date.now(),
    retryCount: 0,
  };

  // Prevent duplicate operations for same entity if pending
  const existingIndex = queue.findIndex((m) => {
    if (m.type !== newMutation.type) return false;
    if (newMutation.type === 'store_config_save') {
      return m.workshopId === newMutation.workshopId;
    }
    return Boolean(m.payload?.id && m.payload.id === newMutation.payload?.id);
  });

  if (existingIndex >= 0) {
    queue[existingIndex] = newMutation;
  } else {
    queue.push(newMutation);
  }

  writeQueue(queue, scope);

  // Try registering background sync if supported
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'SyncManager' in window) {
    navigator.serviceWorker.ready
      .then((reg: any) => {
        if (reg?.sync?.register) {
          return reg.sync.register('alshams-background-sync');
        }
      })
      .catch(() => {});
  }

  return newMutation;
}

/**
 * استرجاع العمليات المعلقة للمستخدم النشط فقط
 */
export function getOfflineMutations(workshopId?: string): OfflineMutation[] {
  const all = readQueue();
  if (!workshopId) return all;
  const canonical = getCachedCurrentWorkshopId(workshopId) || workshopId;
  return all.filter((m) => m.workshopId === canonical || m.workshopId === workshopId);
}

/**
 * عدد العمليات المعلقة في الطابور
 */
export function getPendingOfflineMutationsCount(workshopId?: string): number {
  return getOfflineMutations(workshopId).length;
}

/**
 * حذف عملية بعد نجاح الرفع
 */
export function removeOfflineMutation(id: string, userScope?: string): void {
  const queue = readQueue(userScope).filter((m) => m.id !== id);
  writeQueue(queue, userScope);
}

let isFlushing = false;

const MUTATION_PRIORITY: Record<OfflineMutation['type'], number> = {
  workshop_update: 1,
  store_config_save: 1,
  unit_upsert: 2,
  supplier_upsert: 3,
  customer_upsert: 3,
  employee_upsert: 3,
  material_upsert: 4,
  product_upsert: 4,
  work_order_upsert: 5,
  workshop_order_upsert: 5,
  supplier_invoice_upsert: 5,
  expense_upsert: 5,
  safe_transaction_upsert: 5,
  marketplace_publish: 6,
  order_create: 6,
};

/**
 * تفريغ الطابور ورفع كافة العمليات المعلقة لسحابة Supabase للمستخدم المصادق عليه حالياً فقط
 */
export async function flushOfflineMutations(): Promise<{ synced: number; remaining: number }> {
  if (isFlushing) return { synced: 0, remaining: readQueue().length };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, remaining: readQueue().length };
  }

  // Verify authenticated Supabase session UID before reading/flushing to prevent cross-account writes
  let activeUid: string | null = null;
  let activeToken: string | null = null;
  let activeEmail: string | null = null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    let session = sessionData?.session || null;
    const exp = session?.expires_at;
    if (session && exp && exp * 1000 - Date.now() < 60_000) {
      const refreshed = await supabase.auth.refreshSession().catch(() => null);
      if (refreshed?.data?.session) session = refreshed.data.session;
    }
    activeUid = session?.user?.id || null;
    activeToken = session?.access_token || null;
    activeEmail = session?.user?.email || null;
    cachedActiveUserId = activeUid;
  } catch {}

  const scope = activeUid || 'anon';
  const queue = readQueue(scope);
  const pending = queue
    .filter((item) => {
      if ((item.retryCount || 0) >= 12) return false;
      // Never flush protected workshop/ERP mutations without a verified matching user session
      if (item.type !== 'order_create' && !activeUid) return false;
      if (item.ownerUserId && activeUid && item.ownerUserId !== activeUid) return false;
      return true;
    })
    .sort((a, b) => {
      const pa = MUTATION_PRIORITY[a.type] ?? 10;
      const pb = MUTATION_PRIORITY[b.type] ?? 10;
      if (pa !== pb) return pa - pb;
      return (a.queuedAt || 0) - (b.queuedAt || 0);
    });
  if (pending.length === 0) {
    return { synced: 0, remaining: queue.length };
  }

  isFlushing = true;
  let synced = 0;

  try {
    window.dispatchEvent(
      new CustomEvent(OFFLINE_SYNC_STATUS_EVENT, {
        detail: { status: 'syncing', pending: pending.length },
      })
    );

    const apiHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (activeToken) apiHeaders['Authorization'] = `Bearer ${activeToken}`;
    if (activeEmail) apiHeaders['x-user-email'] = activeEmail;

    for (const item of pending) {
      let success = false;
      const rawWid = item.workshopId || item.payload?.workshop_id || item.payload?.workshopId;
      const wid =
        item.type === 'order_create'
          ? rawWid
          : (await getCurrentWorkshopId(rawWid)) || rawWid;
      if (item.type !== 'order_create' && wid && item.payload && typeof item.payload === 'object') {
        if (item.payload.workshop_id) item.payload.workshop_id = wid;
        if (item.payload.workshopId) item.payload.workshopId = wid;
      }

      // Skip synthetic local-only demo workspaces gracefully
      if (!isValidCloudWorkshopId(wid) && item.type !== 'order_create') {
        removeOfflineMutation(item.id, scope);
        continue;
      }

      try {
        if (item.type === 'store_config_save') {
          const targetWid = item.payload?.workshopId || wid;
          const storeCfg = item.payload?.storeConfig;
          if (targetWid && storeCfg) {
            try {
              const res = await fetch('/api/store/config', {
                method: 'POST',
                headers: apiHeaders,
                body: JSON.stringify({ workshopId: targetWid, storeConfig: storeCfg }),
              });
              const json = await res.json().catch(() => ({}));
              if (res.ok && json?.cloudSynced) {
                success = true;
              }
            } catch {}
            if (!success) {
              const nowIso = new Date().toISOString();
              const { error: wsErr } = await supabase
                .from('workshops')
                .update({ store_config: storeCfg, updated_at: nowIso })
                .eq('id', targetWid);
              if (!wsErr) success = true;
            }
          }
        } else if (item.type === 'marketplace_publish') {
          try {
            const res = await fetch('/api/marketplace/publish', {
              method: 'POST',
              headers: apiHeaders,
              body: JSON.stringify(item.payload),
            });
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.cloudSynced) {
              success = true;
            }
          } catch {}
          if (!success) {
            const { error } = await supabase
              .from('marketplace_products')
              .upsert(item.payload, { onConflict: 'id' });
            if (!error) success = true;
          }
        } else if (item.type === 'product_upsert') {
          const payload = { ...(item.payload || {}) };
          const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          if (payload.id && !uuidRe.test(String(payload.id))) {
            try {
              const mapKey = 'alshams_product_uuid_map_v1';
              const map: Record<string, string> = JSON.parse(localStorage.getItem(mapKey) || '{}');
              const localId = String(payload.id);
              if (!map[localId] || !uuidRe.test(map[localId])) {
                map[localId] =
                  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                    ? crypto.randomUUID()
                    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
                        const r = (Math.random() * 16) | 0;
                        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
                      });
                localStorage.setItem(mapKey, JSON.stringify(map));
              }
              payload.id = map[localId];
            } catch {}
          }
          const { error } = await supabase
            .from('products')
            .upsert(payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'order_create') {
          const { error } = await supabase
            .from('marketplace_orders')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'workshop_update') {
          const { error } = await supabase
            .from('workshops')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'workshop_order_upsert') {
          const { error } = await supabase
            .from('orders')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'unit_upsert') {
          const { error } = await supabase
            .from('units')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'customer_upsert') {
          const { error } = await supabase
            .from('customers')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'supplier_upsert') {
          const { error } = await supabase
            .from('suppliers')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'employee_upsert') {
          const { error } = await supabase
            .from('employees')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'work_order_upsert') {
          const { error } = await supabase
            .from('work_orders')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'supplier_invoice_upsert') {
          const { error } = await supabase
            .from('supplier_invoices')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'expense_upsert') {
          const { error } = await supabase
            .from('expenses')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'safe_transaction_upsert') {
          const { error } = await supabase
            .from('safe_transactions')
            .upsert(item.payload, { onConflict: 'id' });
          if (!error) success = true;
        } else if (item.type === 'material_upsert') {
          if (item.payload?.unit_id) {
            const { error } = await supabase
              .from('materials')
              .upsert(item.payload, { onConflict: 'id' });
            if (!error) success = true;
          } else if (item.payload?.id && wid) {
            const { error } = await supabase
              .from('materials')
              .update({
                name: item.payload.name,
                purchase_price: item.payload.purchase_price,
                current_stock: item.payload.current_stock,
                min_limit: item.payload.min_limit,
              })
              .eq('id', item.payload.id)
              .eq('workshop_id', wid);
            if (!error) success = true;
          }
        }
      } catch (err) {
        console.warn(`[Offline Queue] Failed to sync mutation ${item.id}:`, err);
      }

      if (success) {
        removeOfflineMutation(item.id, scope);
        synced++;
      } else {
        const currentQueue = readQueue(scope);
        const target = currentQueue.find((m) => m.id === item.id);
        if (target) {
          target.retryCount = (target.retryCount || 0) + 1;
          writeQueue(currentQueue, scope);
        }
      }
    }
  } finally {
    isFlushing = false;
    const remaining = readQueue(scope).length;
    window.dispatchEvent(
      new CustomEvent(OFFLINE_SYNC_STATUS_EVENT, {
        detail: { status: remaining === 0 ? 'idle' : 'error', pending: remaining },
      })
    );
  }

  return { synced, remaining: readQueue(scope).length };
}

/**
 * تفعيل مستمعي الشبكة والمزامنة التلقائية
 */
let listenersInitialized = false;
export function initOfflineSyncListeners(): () => void {
  if (typeof window === 'undefined' || listenersInitialized) return () => {};
  listenersInitialized = true;

  const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
    cachedActiveUserId = session?.user?.id || null;
    const pendingCount = readQueue(cachedActiveUserId || 'anon').length;
    window.dispatchEvent(
      new CustomEvent(OFFLINE_QUEUE_EVENT, {
        detail: { pendingCount },
      })
    );
  });

  const handleOnline = () => {
    // Reset transient retry counts on reconnect so queued items retry cleanly
    const current = readQueue();
    if (current.some((m) => m.retryCount > 0)) {
      writeQueue(current.map((m) => ({ ...m, retryCount: 0 })));
    }
    flushOfflineMutations();
  };

  window.addEventListener('online', handleOnline);

  let handleMessage: any = null;
  if ('serviceWorker' in navigator) {
    handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'TRIGGER_OFFLINE_SYNC') {
        flushOfflineMutations();
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
  }

  const interval = setInterval(() => {
    if (navigator.onLine && readQueue().length > 0) {
      flushOfflineMutations();
    }
  }, 20000);

  if (navigator.onLine && readQueue().length > 0) {
    setTimeout(flushOfflineMutations, 1000);
  }

  return () => {
    authSub?.subscription?.unsubscribe();
    window.removeEventListener('online', handleOnline);
    if (handleMessage && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    }
    clearInterval(interval);
    listenersInitialized = false;
  };
}
