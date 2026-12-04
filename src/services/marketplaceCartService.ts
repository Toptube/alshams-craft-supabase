import { MarketplaceCartItem, CustomerAuthUser, InvoiceRecord } from '../types';
import { tenantStorage } from '../db/dexieDB';
import { supabase } from '../lib/supabase';
import { triggerCloudPushForWorkshop, dispatchArtisanNotification } from '../lib/pushNotifications';
import { playNewOrderAlarmSound } from '../lib/sounds';
import { enqueueOfflineMutation } from '../db/offlineMutationQueue';
import { saveStoredMarketBuilderConfig } from '../types/marketplaceBuilder';
import { saveStoredSuppliersMarketBuilderConfig } from '../types/suppliersMarketBuilder';
import { saveStoredLandingCmsConfig } from '../types/landingCms';
import { saveStoredFeatureFlags } from '../types/featureFlags';
import { saveStoredUiLayoutConfig } from '../types/uiLayoutConfig';
import { saveStoredSubscriptionPackagesConfig } from '../types/subscriptions';

const CART_STORAGE_KEY = 'alshams_marketplace_cart';
const CUSTOMER_STORAGE_KEY = 'alshams_customer_session';
const SHIPPING_RATES_KEY = 'alshams_shipping_rates';
const PRIVACY_TOGGLE_KEY = 'alshams_central_shipping_privacy';
const REVIEWS_STORAGE_KEY = 'alshams_marketplace_reviews';
const MARKETPLACE_ORDERS_KEY = 'alshams_marketplace_central_orders';

export const OFFICIAL_PAYMENT_PHONE = '01000996059';
export const OFFICIAL_SUPPORT_PHONE = '01000996059';
export const ADVANCE_PAYMENT_MIN_RATIO = 0.33; // 33%

export interface GovernoratesShippingConfig {
  governorateRates: Record<string, number>;
  packagingFee: number; // مصاريف التغليف والحفظ
  storageAndHandlingFee: number; // مصاريف الفحص والمناولة
  commissionPercent?: number;
  advancePaymentRatio?: number;
}

export const DEFAULT_SHIPPING_CONFIG: GovernoratesShippingConfig = {
  governorateRates: {
    'القاهرة': 50,
    'الجيزة': 50,
    'الإسكندرية': 65,
    'القليوبية': 65,
    'المنوفية': 70,
    'الغربية': 70,
    'الدقهلية': 75,
    'الشرقية': 75,
    'كفر الشيخ': 75,
    'البحيرة': 75,
    'دمياط': 75,
    'بورسعيد': 80,
    'الإسماعيلية': 80,
    'السويس': 80,
    'الفيوم': 85,
    'بني سويف': 85,
    'المنيا': 90,
    'أسيوط': 100,
    'سوهاج': 105,
    'قنا': 110,
    'الأقصر': 115,
    'أسوان': 120,
    'البحر الأحمر': 135,
    'جنوب سيناء': 140,
    'شمال سيناء': 140,
    'مطروح': 135,
    'الوادي الجديد': 145,
  },
  packagingFee: 25,
  storageAndHandlingFee: 20,
};

// Helper to set cookie for 30 days
function setCookie(name: string, value: string, days = 30) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]) : null;
}

// 1. Cart Management
export function getStoredCart(): MarketplaceCartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY) || getCookie(CART_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading cart:', e);
  }
  return [];
}

export function saveStoredCart(cart: MarketplaceCartItem[]): void {
  try {
    const raw = JSON.stringify(cart);
    localStorage.setItem(CART_STORAGE_KEY, raw);
    setCookie(CART_STORAGE_KEY, raw);
    window.dispatchEvent(new CustomEvent('alshams_cart_updated', { detail: cart }));
  } catch (e) {
    console.warn('Failed saving cart:', e);
  }
}

export function addToCart(item: MarketplaceCartItem): MarketplaceCartItem[] {
  const current = getStoredCart();
  const existingIndex = current.findIndex(
    (c) =>
      c.productId === item.productId &&
      c.selectedColor === item.selectedColor &&
      c.selectedSize === item.selectedSize
  );

  if (existingIndex > -1) {
    current[existingIndex].quantity += item.quantity;
    if (Number.isFinite(item.price) && item.price > 0) {
      current[existingIndex].price = item.price;
    }
    if (item.productName) current[existingIndex].productName = item.productName;
    if (item.imageUrl) current[existingIndex].imageUrl = item.imageUrl;
    if (item.customNotes) {
      current[existingIndex].customNotes = item.customNotes;
    }
  } else {
    current.push({
      ...item,
      id: 'cart_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    });
  }

  saveStoredCart(current);
  return current;
}

/**
 * Synchronizes prices of items already sitting in the customer's cart against fresh live cloud products.
 * Ensures any price edit by an artisan reflects instantly in the cart & checkout screen.
 */
export function syncCartPricesWithLiveCatalog(liveProducts: Array<any>): MarketplaceCartItem[] {
  const current = getStoredCart();
  if (!Array.isArray(current) || current.length === 0 || !Array.isArray(liveProducts) || liveProducts.length === 0) {
    return current;
  }
  const byId = new Map<string, any>();
  liveProducts.forEach((p) => {
    if (p && p.id) byId.set(String(p.id), p);
  });

  let changed = false;
  const updated = current.map((item) => {
    const live = byId.get(String(item.productId));
    if (!live) return item;
    let nextPrice = Number(live.store_price ?? live.storePrice ?? live.retail_price ?? live.retailPrice ?? 0);
    const variants: any[] = Array.isArray(live.size_variants)
      ? live.size_variants
      : Array.isArray(live.sizeVariants)
      ? live.sizeVariants
      : [];
    if (item.selectedSize && variants.length > 0) {
      const matched = variants.find((v) => String(v?.label || '').trim() === String(item.selectedSize).trim());
      if (matched) {
        const vp = Number(matched.egpPrice ?? matched.price ?? 0);
        if (vp > 0) nextPrice = vp;
      }
    }
    const disc = live.product_discount || live.productDiscount;
    if (disc?.enabled && nextPrice > 0) {
      const notExpired = !disc.endsAt || new Date(disc.endsAt).getTime() > Date.now();
      if (notExpired) {
        if (disc.type === 'percent' && Number(disc.value) > 0 && Number(disc.value) < 100) {
          nextPrice = Math.max(1, Math.round(nextPrice * (1 - Number(disc.value) / 100)));
        } else if (disc.type === 'fixed' && Number(disc.value) > 0) {
          nextPrice = Math.max(1, Math.round(nextPrice - Number(disc.value)));
        }
      }
    }

    if (nextPrice > 0 && Math.abs(nextPrice - Number(item.price || 0)) >= 0.5) {
      changed = true;
      return {
        ...item,
        price: nextPrice,
        productName: live.product_name || live.productName || item.productName,
      };
    }
    return item;
  });

  if (changed) {
    saveStoredCart(updated);
  }
  return updated;
}

export function updateCartItemQuantity(cartItemId: string, newQty: number): MarketplaceCartItem[] {
  const current = getStoredCart();
  if (newQty <= 0) {
    return removeCartItem(cartItemId);
  }
  const item = current.find((c) => c.id === cartItemId);
  if (item) {
    item.quantity = newQty;
    saveStoredCart(current);
  }
  return current;
}

export function removeCartItem(cartItemId: string): MarketplaceCartItem[] {
  const current = getStoredCart().filter((c) => c.id !== cartItemId);
  saveStoredCart(current);
  return current;
}

export function clearCart(): void {
  saveStoredCart([]);
}

// 2. Customer Auth & Session
export function getStoredCustomerSession(): CustomerAuthUser | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_STORAGE_KEY) || getCookie(CUSTOMER_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Failed reading customer session:', e);
  }
  return null;
}

export function saveStoredCustomerSession(customer: CustomerAuthUser | null): void {
  try {
    if (customer) {
      const raw = JSON.stringify(customer);
      localStorage.setItem(CUSTOMER_STORAGE_KEY, raw);
      setCookie(CUSTOMER_STORAGE_KEY, raw);
    } else {
      localStorage.removeItem(CUSTOMER_STORAGE_KEY);
      if (typeof document !== 'undefined') {
        document.cookie = `${CUSTOMER_STORAGE_KEY}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
      }
    }
    window.dispatchEvent(new CustomEvent('alshams_customer_updated', { detail: customer }));
  } catch (e) {
    console.warn('Failed saving customer session:', e);
  }
}

// 3. Shipping Rates Config
export function getShippingConfig(): GovernoratesShippingConfig {
  try {
    const raw = localStorage.getItem(SHIPPING_RATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SHIPPING_CONFIG,
        ...parsed,
        governorateRates: {
          ...DEFAULT_SHIPPING_CONFIG.governorateRates,
          ...(parsed.governorateRates || {}),
        },
      };
    }
  } catch (e) {
    console.warn('Failed reading shipping config:', e);
  }
  return DEFAULT_SHIPPING_CONFIG;
}

export function saveShippingConfig(cfg: GovernoratesShippingConfig): void {
  try {
    localStorage.setItem(SHIPPING_RATES_KEY, JSON.stringify(cfg));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_shipping_updated', { detail: cfg }));
    }
  } catch (e) {
    console.warn('Failed saving shipping config:', e);
  }
}

export function calculateShippingRate(governorate: string): number {
  const cfg = getShippingConfig();
  return cfg.governorateRates[governorate] ?? 70;
}

// 4. Client Privacy Toggle (Super Admin)
// Default is FALSE initially (show client details to workshops unless Super Admin hides globally or per-workshop)
export function getClientPrivacyActive(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = localStorage.getItem(PRIVACY_TOGGLE_KEY);
  if (raw === null) return false; // default: show all initially per Super Admin request
  return raw === 'true';
}

export function setClientPrivacyActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(PRIVACY_TOGGLE_KEY, String(active));
  window.dispatchEvent(new CustomEvent('alshams_privacy_updated', { detail: active }));
}

export function estimateDeliveryWindow(
  governorate: string,
  minDays = 3,
  maxDays = 5,
  upperExtraDays = 2
): { minDate: Date; maxDate: Date; labelAr: string; isoTarget: string } {
  const remoteGovs = new Set([
    'أسيوط',
    'سوهاج',
    'قنا',
    'الأقصر',
    'أسوان',
    'البحر الأحمر',
    'جنوب سيناء',
    'شمال سيناء',
    'مطروح',
    'الوادي الجديد',
  ]);
  const extra = remoteGovs.has(governorate) ? Math.max(0, upperExtraDays) : 0;
  const minTotal = Math.max(1, minDays + extra);
  const maxTotal = Math.max(minTotal + 1, maxDays + extra);

  const minDate = new Date(Date.now() + minTotal * 864e5);
  const maxDate = new Date(Date.now() + maxTotal * 864e5);
  const fmt = (d: Date) =>
    d.toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'long' });

  return {
    minDate,
    maxDate,
    labelAr: `متوقع الاستلام بين ${fmt(minDate)} و ${fmt(maxDate)}`,
    isoTarget: maxDate.toISOString().split('T')[0],
  };
}

let inFlightPlatformSync: Promise<GovernoratesShippingConfig | null> | null = null;
let lastPlatformSyncedAt = 0;
let lastPlatformSyncedCfg: GovernoratesShippingConfig | null = null;
const PLATFORM_SYNC_TTL_MS = 120_000;

export async function syncPlatformSettingsFromCloud(force = false): Promise<GovernoratesShippingConfig | null> {
  const now = Date.now();
  if (!force && lastPlatformSyncedCfg && now - lastPlatformSyncedAt < PLATFORM_SYNC_TTL_MS) {
    return lastPlatformSyncedCfg;
  }
  if (!force && inFlightPlatformSync) {
    return inFlightPlatformSync;
  }

  const run = async (): Promise<GovernoratesShippingConfig | null> => {
    let cloudSettings: any = null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch('/api/platform-settings', { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          if (data?.settings && typeof data.settings === 'object') {
            cloudSettings = data.settings;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}

    // Fallback directly to Supabase public.platform_settings ONLY if server endpoint returned nothing
    if (!cloudSettings) {
      try {
        const psResult = await Promise.race([
          supabase
            .from('platform_settings')
            .select('value')
            .eq('key', 'global_platform_config')
            .maybeSingle(),
          new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 6000)),
        ]);
        const psRow = (psResult as any)?.data;
        if (psRow?.value && typeof psRow.value === 'object') {
          cloudSettings = psRow.value as any;
        }
      } catch {}
    }

    if (cloudSettings) {
      const mergedCfg: GovernoratesShippingConfig = {
        ...DEFAULT_SHIPPING_CONFIG,
        ...cloudSettings,
        governorateRates: {
          ...DEFAULT_SHIPPING_CONFIG.governorateRates,
          ...(cloudSettings.governorateRates || {}),
        },
      };
      saveShippingConfig(mergedCfg);
      if (typeof cloudSettings.centralShippingPrivacy === 'boolean') {
        setClientPrivacyActive(cloudSettings.centralShippingPrivacy);
      }
      if (cloudSettings.marketBuilder) {
        saveStoredMarketBuilderConfig(cloudSettings.marketBuilder);
      }
      if (cloudSettings.suppliersMarketBuilder) {
        saveStoredSuppliersMarketBuilderConfig(cloudSettings.suppliersMarketBuilder);
      }
      if (cloudSettings.landingCms) {
        saveStoredLandingCmsConfig(cloudSettings.landingCms);
      }
      if (cloudSettings.featureFlags) {
        saveStoredFeatureFlags(cloudSettings.featureFlags);
      }
      if (cloudSettings.uiLayoutConfig) {
        saveStoredUiLayoutConfig(cloudSettings.uiLayoutConfig);
      }
      if (cloudSettings.subscriptionPackagesConfig) {
        saveStoredSubscriptionPackagesConfig(cloudSettings.subscriptionPackagesConfig);
      }
      lastPlatformSyncedCfg = mergedCfg;
      lastPlatformSyncedAt = Date.now();
      return mergedCfg;
    }
    return null;
  };

  inFlightPlatformSync = run().finally(() => {
    inFlightPlatformSync = null;
  });
  return inFlightPlatformSync;
}

// 5. Central Marketplace Orders Storage
export function getCentralMarketplaceOrders(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(MARKETPLACE_ORDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading central marketplace orders:', e);
  }
  return [];
}

export function resolveOrderSource(
  order: Partial<InvoiceRecord> | Record<string, any> | null | undefined
): 'direct_store' | 'marketplace' | 'manual' {
  if (!order) return 'manual';
  const explicit = (order as any).orderSource || (order as any).order_source;
  if (explicit === 'direct_store' || explicit === 'marketplace' || explicit === 'manual') {
    return explicit;
  }
  const rawNotes = String((order as any).notes || '');
  const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
  if (metaMatch) {
    const srcMatch = metaMatch[1].match(/source=(direct_store|marketplace|manual)/);
    if (srcMatch) {
      return srcMatch[1] as 'direct_store' | 'marketplace' | 'manual';
    }
  }
  const orderNum = String((order as any).invoiceNumber || (order as any).orderNumber || (order as any).order_number || '');
  if (
    orderNum.startsWith('SHAMS-') ||
    Boolean((order as any).marketplaceStatus) ||
    Boolean((order as any).governorate) ||
    (order as any).isClientDataHiddenFromArtisan === true
  ) {
    return 'marketplace';
  }
  return 'manual';
}

export async function saveCentralMarketplaceOrder(order: InvoiceRecord): Promise<any> {
  try {
    const resolvedSource = resolveOrderSource(order);
    const normalizedOrder: InvoiceRecord = {
      ...order,
      orderSource: order.orderSource || resolvedSource,
    };
    const orders = getCentralMarketplaceOrders();
    const existingIndex = orders.findIndex((o) => o.id === normalizedOrder.id);
    if (existingIndex > -1) {
      orders[existingIndex] = normalizedOrder;
    } else {
      orders.unshift(normalizedOrder);
    }
    localStorage.setItem(MARKETPLACE_ORDERS_KEY, JSON.stringify(orders));

    // Also persist to Dexie tenant storage under the order's workshopId or 'central'
    const workshopId = normalizedOrder.workshopId || normalizedOrder.tenantId || 'central';
    tenantStorage.saveOrder(normalizedOrder).catch((err) => console.warn('Dexie save order error:', err));

    // 1. Instant Artisan & Workshop Notification in Dexie
    const notifItem = {
      id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      tenantId: workshopId,
      title: `🛍️ طلبية جديدة برقم #${normalizedOrder.invoiceNumber}!`,
      message: `تم استلام طلبية جديدة (${resolvedSource === 'direct_store' ? 'متجرك المباشر' : 'سوق الشمساوية'}) بقيمة ${normalizedOrder.finalTotal} ج.م`,
      type: 'order' as const,
      isRead: false,
      timestamp: Date.now(),
      createdAt: Date.now(),
    };
    tenantStorage.putNotification(notifItem).catch(() => {});

    // 2. Play Loud Order Alarm Audio + Strong Vibration
    try {
      playNewOrderAlarmSound();
    } catch {}

    // 3. System / SW Order Notification
    dispatchArtisanNotification(`🛍️ طلبية شراء جديدة #${normalizedOrder.invoiceNumber}`, {
      body: `طلب جديد بقيمة ${normalizedOrder.finalTotal} ج.م - مطلوب تجهيز المشغولات لتسليم الطلبية.`,
      tag: `order-${normalizedOrder.id}`,
      url: '/#orders',
      kind: 'order',
      skipLocalSound: true,
    }).catch(() => {});

    // 4. Broadcast global event for live panels
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_new_order_received', { detail: normalizedOrder }));
    }

    // 5. Cloud Sync via server /api/marketplace/orders (with Supabase & offline queue fallback)
    const isVerifiedDeposit = Boolean(normalizedOrder.advancePaymentConfirmed && Number(normalizedOrder.paidAmount || 0) > 0);
    const reqDep = Math.max(
      0,
      Math.round(Number(normalizedOrder.requiredDepositAmount ?? normalizedOrder.advancePaymentAmount ?? 0))
    );
    const totalAmt = Math.max(0, Number(normalizedOrder.finalTotal || normalizedOrder.totalAmount || 0));
    const cloudPayload = {
      id: normalizedOrder.id,
      order_number: normalizedOrder.invoiceNumber || `SHAMS-${Date.now().toString().slice(-5)}`,
      workshop_id: workshopId,
      customer_name: normalizedOrder.customerName,
      customer_phone: normalizedOrder.customerPhone,
      customer_address: normalizedOrder.detailedAddress || '',
      governorate: normalizedOrder.governorate || 'القاهرة',
      items: normalizedOrder.items || [],
      subtotal: normalizedOrder.subtotal || 0,
      shipping_fee: normalizedOrder.shipping || normalizedOrder.shippingCost || 0,
      total_amount: totalAmt,
      required_deposit: reqDep,
      deposit_paid: isVerifiedDeposit ? Number(normalizedOrder.paidAmount || 0) : 0,
      remaining_amount: isVerifiedDeposit
        ? Math.max(0, totalAmt - Number(normalizedOrder.paidAmount || 0))
        : totalAmt,
      payment_method: normalizedOrder.paymentMethod || 'vodafone_cash',
      status: reqDep > 0 && !isVerifiedDeposit ? 'pending_deposit' : (normalizedOrder.status || 'pending'),
      marketplaceStatus: normalizedOrder.marketplaceStatus || 'pending_approval',
      advancePaymentConfirmed: isVerifiedDeposit,
      isClientDataHiddenFromArtisan: normalizedOrder.isClientDataHiddenFromArtisan === true,
      orderSource: resolvedSource,
      notes: [
        normalizedOrder.notes,
        normalizedOrder.couponApplied ? `كوبون: ${normalizedOrder.couponApplied} (خصم ${normalizedOrder.discount || 0} ج.م)` : '',
      ]
        .filter(Boolean)
        .join(' | '),
      created_at: new Date(normalizedOrder.createdAt || Date.now()).toISOString(),
      updated_at: new Date(normalizedOrder.updatedAt || Date.now()).toISOString(),
    };

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/api/marketplace/orders', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cloudPayload),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('alshams_order_cloud_synced', {
                detail: {
                  orderId: data.id || normalizedOrder.id,
                  orderNumber: data.order_number || normalizedOrder.invoiceNumber,
                  workshopWhatsappUrl: data.workshopWhatsappUrl || '',
                  workshopPhone: data.workshopPhone || '',
                  workshopBrandName: data.workshopBrandName || '',
                  whatsappAutoSent: Boolean(data.whatsappAutoSent),
                  telegramAutoSent: Boolean(data.telegramAutoSent),
                  requiredDeposit: Number(data.requiredDeposit ?? reqDep),
                  depositVerified: Boolean(data.depositVerified),
                  remainingAmount: Number(data.remainingAmount ?? totalAmt),
                  push: data.push || null,
                },
              })
            );
          }
          return data;
        } else {
          const { error } = await supabase.from('marketplace_orders').insert({
            id: cloudPayload.id,
            order_number: cloudPayload.order_number,
            workshop_id: cloudPayload.workshop_id,
            customer_name: cloudPayload.customer_name,
            customer_phone: cloudPayload.customer_phone,
            customer_address: cloudPayload.customer_address,
            governorate: cloudPayload.governorate,
            items: cloudPayload.items,
            subtotal: cloudPayload.subtotal,
            shipping_fee: cloudPayload.shipping_fee,
            total_amount: cloudPayload.total_amount,
            deposit_paid: cloudPayload.deposit_paid,
            remaining_amount: cloudPayload.remaining_amount,
            payment_method: cloudPayload.payment_method,
            status: cloudPayload.status,
            notes: cloudPayload.notes,
            created_at: cloudPayload.created_at,
            updated_at: cloudPayload.updated_at,
          });
          if (error) {
            enqueueOfflineMutation({ workshopId, type: 'order_create', payload: cloudPayload });
          } else {
            triggerCloudPushForWorkshop({
              workshopId,
              title: `🛍️ أوردر جديد (#${cloudPayload.order_number})!`,
              body: `العميل ${cloudPayload.customer_name} أرسل طلباً بقيمة ${Math.round(cloudPayload.total_amount).toLocaleString('en-US')} ج.م — افتح المتجر الآن.`,
              url: '/#orders',
              kind: 'order',
              tag: `order-${cloudPayload.order_number}`,
              notifySuperAdmin: true,
            }).catch(() => {});
          }
        }
      } catch {
        enqueueOfflineMutation({ workshopId, type: 'order_create', payload: cloudPayload });
      }
    } else {
      enqueueOfflineMutation({ workshopId, type: 'order_create', payload: cloudPayload });
    }
  } catch (e) {
    console.warn('Failed saving central order:', e);
  }
  return null;
}

export function mergeCloudOrdersIntoLocal(cloudOrders: any[]): InvoiceRecord[] {
  const local = getCentralMarketplaceOrders();
  const map = new Map<string, any>();
  local.forEach((o) => {
    if (o && o.id) map.set(o.id, o);
  });

  (cloudOrders || []).forEach((row: any) => {
    if (!row || !row.id) return;
    const prev = map.get(row.id) || {};
    const metaMatch = String(row.notes || '').match(/\[META:([^\]]+)\]/);
    let hidden = row.isClientDataHiddenFromArtisan;
    let confirmed = row.advancePaymentConfirmed;
    let mpStatus = row.marketplaceStatus;
    let orderSource = row.orderSource || row.order_source;
    let reqDep = row.requiredDepositAmount;
    let depCode = row.depositVerificationCode;
    if (metaMatch) {
      if (hidden === undefined) hidden = metaMatch[1].includes('hidden=1');
      if (confirmed === undefined) confirmed = metaMatch[1].includes('depVerified=1') || metaMatch[1].includes('confirmed=1');
      if (reqDep === undefined) {
        const mDep = metaMatch[1].match(/depReq=(\d+)/);
        if (mDep) reqDep = Number(mDep[1]);
      }
      if (!depCode) {
        const mCode = metaMatch[1].match(/depCode=(\d{4,8})/);
        if (mCode) depCode = mCode[1];
      }
      if (!mpStatus) {
        const mSt = metaMatch[1].match(/mpStatus=([^;\]]+)/);
        if (mSt) mpStatus = mSt[1];
      }
      if (!orderSource) {
        const mSrc = metaMatch[1].match(/source=(direct_store|marketplace|manual)/);
        if (mSrc) orderSource = mSrc[1];
      }
    }
    const cleanNotes = String(row.notes || prev.notes || '').replace(/\[META:[^\]]+\]/g, '').trim();
    const resolvedSource = resolveOrderSource({
      ...prev,
      ...row,
      orderSource: orderSource || prev.orderSource,
    });
    const isDepConfirmed =
      confirmed !== undefined
        ? Boolean(confirmed)
        : Number(row.deposit_paid ?? 0) > 0 || Boolean(prev.advancePaymentConfirmed);
    const totalAmt = Number(row.finalTotal ?? row.total_amount ?? prev.finalTotal ?? 0);
    const paidAmt = isDepConfirmed
      ? Number(row.paidAmount ?? row.deposit_paid ?? prev.paidAmount ?? 0)
      : 0;
    const requiredDepositAmt = Number(
      reqDep ?? row.advancePaymentAmount ?? prev.requiredDepositAmount ?? prev.advancePaymentAmount ?? 0
    );
    const remainingAmt = isDepConfirmed
      ? Number(row.remainingAmount ?? row.remaining_amount ?? Math.max(0, totalAmt - paidAmt))
      : totalAmt;

    map.set(row.id, {
      ...prev,
      id: row.id,
      invoiceNumber: row.invoiceNumber || row.order_number || prev.invoiceNumber || row.id,
      workshopId: row.workshopId || row.workshop_id || prev.workshopId || 'central',
      tenantId: row.workshopId || row.workshop_id || prev.tenantId || 'central',
      customerName: row.customerName || row.customer_name || prev.customerName || 'عميل',
      customerPhone: row.customerPhone || row.customer_phone || prev.customerPhone || '',
      detailedAddress: row.detailedAddress || row.customer_address || prev.detailedAddress || '',
      governorate: row.governorate || prev.governorate || 'القاهرة',
      items: Array.isArray(row.items) ? row.items : (prev.items || []),
      subtotal: Number(row.subtotal ?? prev.subtotal ?? 0),
      shipping: Number(row.shipping_fee ?? row.shippingCost ?? prev.shipping ?? 0),
      shippingCost: Number(row.shippingCost ?? row.shipping_fee ?? prev.shippingCost ?? 0),
      finalTotal: totalAmt,
      totalAmount: totalAmt,
      paidAmount: paidAmt,
      advancePaymentAmount: requiredDepositAmt,
      requiredDepositAmount: requiredDepositAmt,
      depositVerificationCode: depCode || prev.depositVerificationCode,
      remainingAmount: remainingAmt,
      paymentMethod: row.paymentMethod || row.payment_method || prev.paymentMethod || 'instapay',
      status: row.status || prev.status || 'pending',
      marketplaceStatus: mpStatus || prev.marketplaceStatus || 'pending_approval',
      advancePaymentConfirmed: isDepConfirmed,
      isClientDataHiddenFromArtisan: hidden !== undefined ? Boolean(hidden) : Boolean(prev.isClientDataHiddenFromArtisan),
      orderSource: resolvedSource,
      notes: cleanNotes || undefined,
      targetDeliveryDate: row.targetDeliveryDate || prev.targetDeliveryDate,
      createdAt: prev.createdAt || (row.created_at ? new Date(row.created_at).getTime() : Date.now()),
      updatedAt: row.updatedAt || (row.updated_at ? new Date(row.updated_at).getTime() : Date.now()),
    });
  });

  const merged = Array.from(map.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );
  try {
    localStorage.setItem(MARKETPLACE_ORDERS_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

export async function updateCentralMarketplaceOrderStatus(
  orderId: string,
  updates: Partial<InvoiceRecord>,
  userEmail?: string
): Promise<{ success: boolean; cloudSynced?: boolean }> {
  const orders = getCentralMarketplaceOrders();
  const order = orders.find((o) => o.id === orderId);
  if (order) {
    Object.assign(order, updates, { updatedAt: Date.now() });
    localStorage.setItem(MARKETPLACE_ORDERS_KEY, JSON.stringify(orders));
    tenantStorage.saveOrder(order).catch((err) => console.warn('Dexie save order error:', err));
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (userEmail) headers['x-user-email'] = userEmail;
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) headers['Authorization'] = `Bearer ${data.session.access_token}`;
    } catch {}

    const res = await fetch(`/api/admin/marketplace/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      return { success: true, cloudSynced: Boolean(json.cloudSynced) };
    }
  } catch {}

  return { success: false, cloudSynced: false };
}

// 6. Verified Reviews & Rating Guard
export interface ProductReviewItem {
  id: string;
  productId: string;
  authorName: string;
  authorPhone?: string;
  rating: number; // 1 - 5
  comment: string;
  date: string;
  verifiedBuyer: boolean;
  orderId?: string;
}

export function getProductReviews(productId: string): ProductReviewItem[] {
  try {
    const raw = localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (raw) {
      const all: Record<string, ProductReviewItem[]> = JSON.parse(raw);
      return all[productId] || [];
    }
  } catch (e) {
    console.warn('Failed reading reviews:', e);
  }
  return [];
}

export function addProductReview(
  productId: string,
  review: Omit<ProductReviewItem, 'id' | 'date'>
): ProductReviewItem {
  const raw = localStorage.getItem(REVIEWS_STORAGE_KEY);
  const all: Record<string, ProductReviewItem[]> = raw ? JSON.parse(raw) : {};
  const current = all[productId] || [];

  const newRev: ProductReviewItem = {
    ...review,
    id: 'rev_' + Date.now(),
    date: new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }),
  };

  all[productId] = [newRev, ...current];
  localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(all));
  return newRev;
}

// Check if customer is a verified buyer who actually received this product
export function canCustomerReviewProduct(productId: string, customerPhone?: string): { allowed: boolean; reason?: string } {
  if (!customerPhone || !customerPhone.trim()) {
    return {
      allowed: false,
      reason: 'يجب تسجيل الدخول أو إدخال رقم هاتفك للتحقق من سجل استلام المشغولة.',
    };
  }

  const orders = getCentralMarketplaceOrders();
  const normalizedPhone = customerPhone.replace(/\D/g, '');

  const deliveredOrderWithProduct = orders.find((o) => {
    const orderPhone = (o.customerPhone || '').replace(/\D/g, '');
    const phoneMatches = orderPhone.length >= 8 && normalizedPhone.endsWith(orderPhone.slice(-8));
    const isDelivered = o.status === 'completed' || o.marketplaceStatus === 'delivered';
    const hasProduct = o.items?.some((i) => i.productId === productId);
    return phoneMatches && isDelivered && hasProduct;
  });

  if (!deliveredOrderWithProduct) {
    return {
      allowed: false,
      reason: 'حماية الشمساوية: التقييم متاح فقط للعملاء الذين استلموا هذه المشغولة بنجاح وتم فحصها وتسليمها.',
    };
  }

  return { allowed: true };
}
