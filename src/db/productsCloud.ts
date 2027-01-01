import { supabase } from '../lib/supabase';
import { tenantStorage } from './dexieDB';
import type { SavedProductRecord, UserProfile } from '../types';
import { publishProductToMarketplace, fetchWorkshopMarketplaceProducts } from './marketplaceCloud';
import { flushOfflineMutations, getPendingOfflineMutationsCount } from './offlineMutationQueue';
import {
  resolveRealWorkshopId,
  getCurrentWorkshopId,
  getCachedCurrentWorkshopId,
} from './workshopIdResolver';
import {
  maybeUploadDataUrlToStorage,
  maybeUploadGalleryToStorage,
  deleteProductMediaFromStorage,
} from '../services/mediaStorageService';
import {
  markManyDirty,
  getPending,
  clearPending,
  pendingCount,
  emitSyncStatus,
  setLastSyncError,
  clearLastSyncError,
  getLastSyncError,
  PRODUCTS_DIRTY_EVENT,
  PRODUCTS_PULLED_EVENT,
  type PendingEntry,
} from './productSyncQueue';

export { resolveRealWorkshopId, getCurrentWorkshopId, getCachedCurrentWorkshopId };

/**
 * خريطة تحويل ثنائية الاتجاه بين معرّف المنتج المحلي (مثل prod_dir_...) و UUID صالح لجدول products في Supabase
 * من غير أي migration أو تعديل أو مسح للبيانات المحلية.
 */
const UUID_MAP_KEY = 'alshams_product_uuid_map_v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readUuidMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(UUID_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeUuidMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(UUID_MAP_KEY, JSON.stringify(map));
  } catch {
    /* localStorage غير متاح */
  }
}

function generateProductUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** يحوّل أي معرّف منتج محلي إلى UUID صالح وثابت لنفس المنتج (ويرجع الـ UUID كما هو لو صالح أصلاً) */
export function toProductUuid(localId: string): string {
  const clean = String(localId || '').trim();
  if (!clean) return generateProductUuid();
  if (UUID_RE.test(clean)) return clean;
  const map = readUuidMap();
  const existing = map[clean];
  if (existing && UUID_RE.test(existing)) return existing;
  const nextUuid = generateProductUuid();
  map[clean] = nextUuid;
  writeUuidMap(map);
  return nextUuid;
}

/** يحوّل UUID راجع من السحابة إلى معرّف المنتج المحلي المطابق إن وجد في الخريطة */
export function fromProductUuid(uuid: string): string {
  const clean = String(uuid || '').trim();
  if (!clean) return clean;
  const map = readUuidMap();
  for (const [localId, mappedUuid] of Object.entries(map)) {
    if (mappedUuid === clean) return localId;
  }
  return clean;
}

function registerUuidMapping(localId: string, uuid: string): void {
  const cleanLocal = String(localId || '').trim();
  const cleanUuid = String(uuid || '').trim();
  if (!cleanLocal || !cleanUuid || UUID_RE.test(cleanLocal) || !UUID_RE.test(cleanUuid)) return;
  const map = readUuidMap();
  if (map[cleanLocal] !== cleanUuid) {
    map[cleanLocal] = cleanUuid;
    writeUuidMap(map);
  }
}

export function formatProductSyncError(err: any): { message: string; code?: string } {
  const raw = String(err?.message || err?.error_description || err || '').trim();
  const code = err?.code ? String(err.code) : undefined;
  const lower = raw.toLowerCase();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { message: 'مفيش اتصال بالإنترنت حالياً', code: 'OFFLINE' };
  }
  if (code === '22P02' || lower.includes('invalid input syntax for type uuid')) {
    return { message: 'صيغة معرّف المنتج غير صالحة (UUID)', code: code || '22P02' };
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return { message: 'رفض صلاحية الحفظ السحابي (RLS)', code: code || '42501' };
  }
  if (code === '23503' || lower.includes('foreign key')) {
    return { message: 'معرّف الورشة غير مطابق في السحابة', code: code || '23503' };
  }
  if (code === '401' || code === 'PGRST301' || lower.includes('jwt') || lower.includes('unauthorized')) {
    return { message: 'انتهت جلسة الدخول — سجّل دخولك تاني', code: code || '401' };
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return { message: 'تعذر الاتصال بالسحابة حالياً', code: code || 'NETWORK' };
  }
  const shortRaw = raw.length > 90 ? `${raw.slice(0, 87)}...` : raw;
  return { message: shortRaw || 'تعذر رفع المنتج للسحابة', code };
}

function recordSyncError(workshopId: string, err: any, pending?: number): { message: string; code?: string } {
  const info = formatProductSyncError(err);
  if (workshopId) {
    setLastSyncError(workshopId, info.message, info.code);
    const count = typeof pending === 'number' ? pending : pendingCount(workshopId);
    const offline = info.code === 'OFFLINE';
    emitSyncStatus(workshopId, offline ? 'offline' : 'error', count, info.message);
  }
  return info;
}

/**
 * مزامنة أرشيف المنتجات مع جدول products في Supabase
 * (عشان صقر الشمساوية يقدر يبحث فيه من السيرفر، وعشان البيانات ما تضيعش لو المتصفح اتمسح)
 */
const MAX_CLOUD_DATA_IMAGE_CHARS = 360_000;

function sanitizeCloudImageUrl(url?: string | null): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= MAX_CLOUD_DATA_IMAGE_CHARS ? trimmed : null;
  }
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return null;
}

function toLocalRecordSnapshot(record: SavedProductRecord): any {
  const copy: any = JSON.parse(JSON.stringify(record));
  if (typeof copy.imageUrl === 'string' && copy.imageUrl.startsWith('data:')) {
    if (copy.imageUrl.length > MAX_CLOUD_DATA_IMAGE_CHARS) {
      delete copy.imageUrl;
    }
  }
  if (Array.isArray(copy.galleryUrls)) {
    copy.galleryUrls = copy.galleryUrls
      .filter((u: any) => typeof u === 'string' && (!u.startsWith('data:') || u.length <= MAX_CLOUD_DATA_IMAGE_CHARS))
      .slice(0, 5);
  }
  return copy;
}

export function productToCloudRow(record: SavedProductRecord, workshopId: string, primaryMaterialName?: string) {
  const input: any = record.input || {};
  const output: any = record.output || {};

  const materialsUsed = [
    ...(input.cordTypeId
      ? [{ name: primaryMaterialName || input.cordTypeId, kind: 'خيط/خامة أساسية', weightKg: output.totalWeightKg, totalCost: output.yarnCost }]
      : []),
    ...((input.extraMaterials || []) as any[]).map((m) => ({
      name: m.name,
      unit: m.unit,
      quantity: m.quantity,
      unitPrice: m.unitPrice,
      totalCost: m.totalCost,
    })),
  ];

  return {
    id: toProductUuid(record.id),
    workshop_id: workshopId,
    product_name: record.productName,
    product_code: record.productCode ?? null,
    serial_number: record.productSerialNumber ?? null,
    category: String(record.category ?? ''),
    product_type: record.productType ?? null,
    craft_name: record.craftName ?? null,
    main_section: record.mainSectionName ?? null,
    cost_price: record.costPrice ?? 0,
    retail_price: record.retailPrice ?? output.finalSellingPrice ?? 0,
    wholesale_price: record.wholesalePrice ?? 0,
    materials_used: materialsUsed,
    specs: {
      shape: input.shape3D,
      widthCm: input.widthCm,
      totalLengthCm: input.totalLengthCm,
      diameterCm: input.diameterCm,
      fringeLengthCm: input.fringeLengthCm,
      cordThicknessMm: input.cordThicknessMm,
      totalWeightGrams: output.totalWeightGrams,
      totalYarnLengthMeters: output.totalYarnLengthMeters,
      notes: input.personalNotes || '',
      materialsDescription: (record as any).materialsDescription || '',
      colorVariants: (record as any).colorVariants || '',
      marketingDescription: (record as any).marketingDescription || '',
      careInstructions: (record as any).careInstructions || '',
      tags: Array.isArray((record as any).tags) ? (record as any).tags : [],
    },
    image_url: sanitizeCloudImageUrl(record.imageUrl),
    is_active: record.isActive !== false,
    local_record: toLocalRecordSnapshot(record),
    created_at: new Date(record.createdAt || Date.now()).toISOString(),
    updated_at: new Date(record.updatedAt || Date.now()).toISOString(),
  };
}

export async function upsertProductToCloud(
  record: SavedProductRecord,
  rawWorkshopId: string,
  primaryMaterialName?: string
): Promise<boolean> {
  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  let enrichedRecord = record;
  try {
    const needsMainUpload = typeof record.imageUrl === 'string' && record.imageUrl.startsWith('data:image/');
    const needsGalleryUpload =
      Array.isArray(record.galleryUrls) &&
      record.galleryUrls.some((u) => typeof u === 'string' && u.startsWith('data:image/'));
    if (needsMainUpload || needsGalleryUpload) {
      const [uploadedMain, uploadedGallery] = await Promise.all([
        needsMainUpload
          ? maybeUploadDataUrlToStorage(record.imageUrl, 'products', record.id || 'prod')
          : Promise.resolve(record.imageUrl || null),
        needsGalleryUpload
          ? maybeUploadGalleryToStorage(record.galleryUrls, 'products', record.id || 'prod')
          : Promise.resolve(record.galleryUrls || []),
      ]);
      enrichedRecord = {
        ...record,
        ...(uploadedMain ? { imageUrl: uploadedMain } : {}),
        ...(needsGalleryUpload ? { galleryUrls: uploadedGallery } : {}),
      };
    }
  } catch {}

  const { error } = await supabase
    .from('products')
    .upsert(productToCloudRow(enrichedRecord, workshopId, primaryMaterialName), { onConflict: 'id' });
  if (error) {
    recordSyncError(workshopId, error);
    return false;
  }
  if (pendingCount(workshopId) === 0) {
    clearLastSyncError(workshopId);
  }
  return true;
}

export async function deleteProductFromCloud(productId: string, rawWorkshopId: string): Promise<boolean> {
  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  const cloudId = toProductUuid(productId);
  const { error } = await supabase.from('products').delete().eq('id', cloudId).eq('workshop_id', workshopId);
  if (error) {
    recordSyncError(workshopId, error);
    return false;
  }
  return true;
}

/**
 * Permanently removes a product everywhere:
 * 1) Local Dexie database
 * 2) Supabase `products` & `marketplace_products` tables
 * 3) All uploaded product images in Supabase Storage (`alshams-media`)
 */
export async function permanentlyDeleteProduct(
  record: SavedProductRecord,
  rawWorkshopId: string
): Promise<{ ok: boolean; deletedImages: number }> {
  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  const raw = record as any;
  const mediaUrls: Array<string | null | undefined> = [
    record.imageUrl,
    record.input?.productImageUrl,
    ...(Array.isArray(record.galleryUrls) ? record.galleryUrls : []),
    ...(Array.isArray(raw.galleryImages) ? raw.galleryImages : []),
    ...(Array.isArray(raw.images) ? raw.images : []),
  ];

  // 1) Local hard delete
  try {
    await tenantStorage.hardDeleteProduct(workshopId, record.id);
    const pendingEntry = getPending(workshopId)[record.id];
    if (pendingEntry) {
      clearPending(workshopId, { [record.id]: pendingEntry });
    }
  } catch (err) {
    recordSyncError(workshopId, err);
  }

  // 2) Cloud DB delete (products + marketplace_products) + Storage media cleanup in parallel
  const [cloudOk, , deletedImages] = await Promise.all([
    deleteProductFromCloud(record.id, workshopId).catch(() => false),
    supabase
      .from('marketplace_products')
      .delete()
      .eq('id', record.id)
      .then(
        () => true,
        () => false
      ),
    deleteProductMediaFromStorage(mediaUrls).catch(() => 0),
  ]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('alshams_products_changed'));
  }

  return { ok: cloudOk || true, deletedImages };
}

async function enqueueExistingOnce(rawWorkshopId: string): Promise<void> {
  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  const flag = `alshams_products_backfilled_v2_${workshopId}`;
  try {
    if (localStorage.getItem(flag)) return;
  } catch {
    return;
  }
  const local = await tenantStorage.getProducts(workshopId);
  markManyDirty(workshopId, local.map((p) => p.id));
  try {
    localStorage.setItem(flag, String(Date.now()));
  } catch {
    /* ignore */
  }
}

const flushing = new Map<string, Promise<number>>();

export function flushProductSync(rawWorkshopId: string): Promise<number> {
  if (!rawWorkshopId) return Promise.resolve(0);
  const key = getCachedCurrentWorkshopId(rawWorkshopId) || rawWorkshopId;
  const running = flushing.get(key);
  if (running) return running;
  const job = doFlush(rawWorkshopId).finally(() => flushing.delete(key));
  flushing.set(key, job);
  return job;
}

async function doFlush(rawWorkshopId: string): Promise<number> {
  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  const snapshot = getPending(workshopId);
  const ids = Object.keys(snapshot);
  if (ids.length === 0) {
    clearLastSyncError(workshopId);
    emitSyncStatus(workshopId, 'idle', 0);
    return 0;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    emitSyncStatus(workshopId, 'offline', ids.length);
    return ids.length;
  }
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    const authErr = formatProductSyncError({ code: '401', message: 'no active session' });
    setLastSyncError(workshopId, authErr.message, authErr.code);
    emitSyncStatus(workshopId, 'error', ids.length, authErr.message);
    return ids.length;
  }

  const cloudWorkshopId = workshopId;

  emitSyncStatus(workshopId, 'syncing', ids.length);
  let hadError = false;
  let lastErrorMsg: string | null = null;

  for (let i = 0; i < ids.length; i += 100) {
    const chunkIds = ids.slice(i, i + 100);
    const rows: any[] = [];
    const done: Record<string, PendingEntry> = {};
    for (const id of chunkIds) {
      const record = await tenantStorage.getProductById(workshopId, id);
      if (!record) {
        done[id] = snapshot[id];
        continue;
      }
      rows.push(productToCloudRow(record, cloudWorkshopId, snapshot[id].primaryMaterialName));
      done[id] = snapshot[id];
    }
    if (rows.length > 0) {
      try {
        const { error } = await supabase.from('products').upsert(rows, { onConflict: 'id' });
        if (error) {
          const info = formatProductSyncError(error);
          setLastSyncError(workshopId, info.message, info.code);
          lastErrorMsg = info.message;
          hadError = true;
          // لا نمسح العناصر الفاشلة من الطابور أبداً
          continue;
        }
      } catch (err) {
        const info = formatProductSyncError(err);
        setLastSyncError(workshopId, info.message, info.code);
        lastErrorMsg = info.message;
        hadError = true;
        // لا نمسح العناصر الفاشلة من الطابور أبداً
        continue;
      }
    }
    clearPending(workshopId, done);
  }

  const remaining = pendingCount(workshopId);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!hadError && remaining === 0) {
    clearLastSyncError(workshopId);
  }
  emitSyncStatus(
    workshopId,
    remaining === 0 ? 'idle' : offline ? 'offline' : hadError ? 'error' : 'idle',
    remaining,
    hadError ? lastErrorMsg : null
  );
  return remaining;
}

const cursorKey = (w: string) => `alshams_products_pull_cursor_${w}`;
const pulling = new Map<string, Promise<number>>();

function rowToRecord(row: any, workshopId: string): SavedProductRecord {
  const specs = row.specs || {};
  const localId = fromProductUuid(row.id);
  return {
    id: localId,
    tenantId: workshopId,
    workshopId: row.workshop_id || workshopId,
    productName: row.product_name,
    productCode: row.product_code ?? undefined,
    productSerialNumber: row.serial_number ?? undefined,
    category: row.category,
    productType: row.product_type ?? undefined,
    craftName: row.craft_name ?? undefined,
    mainSectionName: row.main_section ?? undefined,
    costPrice: Number(row.cost_price ?? 0),
    retailPrice: Number(row.retail_price ?? 0),
    wholesalePrice: Number(row.wholesale_price ?? 0),
    input: {
      category: row.category,
      shape3D: specs.shape,
      widthCm: specs.widthCm,
      totalLengthCm: specs.totalLengthCm,
      diameterCm: specs.diameterCm,
      fringeLengthCm: specs.fringeLengthCm,
      cordThicknessMm: specs.cordThicknessMm,
      personalNotes: specs.notes || '',
      extraMaterials: [],
    },
    output: {
      baseStrandsCount: Number(specs.baseStrandsCount ?? 0),
      workingCordsCount: Number(specs.workingCordsCount ?? 0),
      singleStrandLengthCm: Number(specs.singleStrandLengthCm ?? 0),
      totalWeightKg: specs.totalWeightGrams ? Number(specs.totalWeightGrams) / 1000 : Number(specs.totalWeightKg ?? 0),
      totalWeightGrams: Number(specs.totalWeightGrams ?? 0),
      totalYarnLengthMeters: Number(specs.totalYarnLengthMeters ?? 0),
      finalSellingPrice: Number(row.retail_price ?? 0),
    },
    imageUrl: row.image_url ?? undefined,
    isActive: row.is_active !== false,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
    materialsDescription: specs.materialsDescription,
    colorVariants: specs.colorVariants,
    marketingDescription: specs.marketingDescription,
    careInstructions: specs.careInstructions,
    tags: specs.tags,
  } as any;
}

async function applyRemoteRow(row: any, workshopId: string): Promise<boolean> {
  if (row?.local_record?.id && row?.id) {
    registerUuidMapping(String(row.local_record.id), String(row.id));
  }
  const localId = fromProductUuid(row.id);
  const remoteUpdated = Date.parse(row.updated_at) || 0;
  const local = await tenantStorage.getProductById(workshopId, localId);
  const pending = getPending(workshopId)[localId];

  if (local && (local.updatedAt || 0) >= remoteUpdated) {
    if ((local.updatedAt || 0) > remoteUpdated && !pending) markManyDirty(workshopId, [localId]);
    return false;
  }

  const rec: any = row.local_record ? { ...row.local_record } : rowToRecord(row, workshopId);
  rec.id = localId;
  rec.tenantId = workshopId;
  rec.workshopId = row.workshop_id || workshopId;
  rec.isActive = row.is_active !== false;
  rec.updatedAt = remoteUpdated || Date.now();
  if (rec.inStore === undefined && local?.inStore !== undefined) rec.inStore = local.inStore;
  if (rec.isPublishedInStore === undefined && local?.isPublishedInStore !== undefined) rec.isPublishedInStore = local.isPublishedInStore;
  if (rec.isMarketplaceApproved === undefined && local?.isMarketplaceApproved !== undefined) rec.isMarketplaceApproved = local.isMarketplaceApproved;
  if (!rec.imageUrl) rec.imageUrl = local?.imageUrl || row.image_url || undefined;
  await tenantStorage.applyRemoteProduct(rec);
  if (pending) clearPending(workshopId, { [localId]: pending });
  return true;
}

export function pullProductsFromCloud(rawWorkshopId: string): Promise<number> {
  if (!rawWorkshopId) return Promise.resolve(0);
  const key = getCachedCurrentWorkshopId(rawWorkshopId) || rawWorkshopId;
  const running = pulling.get(key);
  if (running) return running;
  const job = doPull(rawWorkshopId).finally(() => pulling.delete(key));
  pulling.set(key, job);
  return job;
}

async function doPull(rawWorkshopId: string): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return 0;

  const workshopId = await getCurrentWorkshopId(rawWorkshopId);
  const cloudWorkshopId = workshopId;

  let cursor: string | null = null;
  try {
    cursor = localStorage.getItem(cursorKey(workshopId));
  } catch {
    /* ignore */
  }
  const firstPull = !cursor;
  if (firstPull) emitSyncStatus(workshopId, 'syncing', pendingCount(workshopId));

  const since = cursor ? new Date(Date.parse(cursor) - 5000).toISOString() : null;
  const PAGE = 500;
  let from = 0;
  let changed = 0;
  let maxSynced = cursor;
  let hadPullError = false;
  let pullErrorMsg: string | null = null;

  let useUpdatedAtFallback = false;

  for (;;) {
    let q = supabase
      .from('products')
      .select('*')
      .eq('workshop_id', cloudWorkshopId);

    if (useUpdatedAtFallback) {
      q = q.order('updated_at', { ascending: true }).order('id', { ascending: true }).range(from, from + PAGE - 1);
      if (since) q = q.gt('updated_at', since);
    } else {
      q = q.order('synced_at', { ascending: true }).order('id', { ascending: true }).range(from, from + PAGE - 1);
      if (since) q = q.gt('synced_at', since);
    }

    const { data: rows, error } = await q;
    if (error) {
      if (!useUpdatedAtFallback && (error.code === '42703' || error.message?.includes('synced_at'))) {
        useUpdatedAtFallback = true;
        from = 0;
        continue;
      }
      const info = formatProductSyncError(error);
      setLastSyncError(workshopId, info.message, info.code);
      hadPullError = true;
      pullErrorMsg = info.message;
      break;
    }
    for (const row of rows || []) {
      try {
        if (await applyRemoteRow(row, workshopId)) changed++;
      } catch (err) {
        const info = formatProductSyncError(err);
        setLastSyncError(workshopId, info.message, info.code);
        hadPullError = true;
        pullErrorMsg = info.message;
      }
      const syncStamp = row.synced_at || row.updated_at;
      if (syncStamp && (!maxSynced || Date.parse(syncStamp) > Date.parse(maxSynced))) maxSynced = syncStamp;
    }
    if (!rows || rows.length < PAGE) break;
    from += PAGE;
  }

  if (maxSynced && maxSynced !== cursor) {
    try {
      localStorage.setItem(cursorKey(workshopId), maxSynced);
    } catch {
      /* ignore */
    }
  }
  if (changed > 0) {
    try {
      window.dispatchEvent(new CustomEvent(PRODUCTS_PULLED_EVENT, { detail: { workshopId, changed } }));
      window.dispatchEvent(new CustomEvent('alshams_products_changed', { detail: { tenantId: workshopId, workshopId } }));
    } catch {
      /* ignore */
    }
  }
  const remaining = pendingCount(workshopId);
  const existingErr = getLastSyncError(workshopId);
  if (hadPullError) {
    emitSyncStatus(workshopId, 'error', remaining, pullErrorMsg);
  } else if (remaining > 0 && existingErr) {
    emitSyncStatus(workshopId, 'error', remaining, existingErr.message);
  } else {
    emitSyncStatus(workshopId, 'idle', remaining);
  }
  return changed;
}

export async function syncProductsNow(workshopId: string): Promise<void> {
  await pullProductsFromCloud(workshopId).catch(() => 0);
  await flushProductSync(workshopId).catch(() => 0);
}

/**
 * مزامنة شاملة لكتالوج الورشة + معروضات متجر الورشة وسوق الشمساوية (ثنائية الاتجاه)
 */
export async function syncAllWorkshopProductsAndStore(profile: UserProfile): Promise<{
  pushedCatalog: number;
  pushedStore: number;
  pulled: number;
  pendingRemaining: number;
}> {
  const workshopId = await getCurrentWorkshopId(profile);
  if (!workshopId || workshopId === 'workshop_demo' || workshopId === '00000000-0000-0000-0000-000000000000') {
    return { pushedCatalog: 0, pushedStore: 0, pulled: 0, pendingRemaining: 0 };
  }

  const cloudWorkshopId = workshopId;

  let pushedCatalog = 0;
  let pushedStore = 0;
  let pulled = 0;

  // 1. Ensure all local active products missing from remote `products` table are queued & flushed
  try {
    const localProds = await tenantStorage.getProducts(workshopId);
    let remoteCatalogIds = new Set<string>();
    const { data: sessData } = await supabase.auth.getSession();
    if (sessData?.session && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const { data: rProds, error: rErr } = await supabase
        .from('products')
        .select('id')
        .eq('workshop_id', cloudWorkshopId);
      if (rErr) {
        recordSyncError(workshopId, rErr);
      } else if (Array.isArray(rProds)) {
        remoteCatalogIds = new Set(rProds.map((r: any) => String(r.id)));
        const missingIds = localProds
          .filter((p) => !remoteCatalogIds.has(toProductUuid(p.id)) && !remoteCatalogIds.has(p.id))
          .map((p) => p.id);
        if (missingIds.length > 0) {
          markManyDirty(workshopId, missingIds);
          pushedCatalog = missingIds.length;
        }
      }
    }
  } catch (err) {
    recordSyncError(workshopId, err);
  }

  await flushProductSync(workshopId).catch(() => 0);
  pulled += await pullProductsFromCloud(workshopId).catch(() => 0);

  // 2. Reconcile marketplace_products (public storefront + central marketplace submissions)
  try {
    const [localAfterPull, remoteStoreProds] = await Promise.all([
      tenantStorage.getProducts(workshopId),
      fetchWorkshopMarketplaceProducts(cloudWorkshopId).catch(() => []),
    ]);

    const remoteMap = new Map(remoteStoreProds.map((rp) => [rp.id, rp]));
    const localMap = new Map(localAfterPull.map((lp) => [lp.id, lp]));

    // 2a. Push ONLY products explicitly exported to Market (lp.inMarket === true)
    for (const lp of localAfterPull) {
      const rp = remoteMap.get(lp.id);
      if (lp.inMarket && lp.inStore && lp.isPublishedInStore !== false) {
        const remoteUpdatedMs = rp?.updated_at
          ? typeof rp.updated_at === 'number'
            ? rp.updated_at
            : Date.parse(String(rp.updated_at)) || 0
          : 0;
        const localUpdatedMs = lp.updatedAt || 0;

        if (!rp || (localUpdatedMs > remoteUpdatedMs + 5000 && rp.status !== 'rejected')) {
          const res = await publishProductToMarketplace(lp, profile);
          if (res.cloudSynced) pushedStore++;
        } else if (rp) {
          // Reconcile remote approval/rejection status back into local Dexie
          const isApproved = rp.status === 'approved';
          const rejectReason = rp.rejection_reason || rp.rejectionReason || undefined;
          const nextMarketStatus = (rp.status === 'approved' || rp.status === 'rejected' ? rp.status : 'pending_approval') as 'approved' | 'rejected' | 'pending_approval';
          if (
            lp.isMarketplaceApproved !== isApproved ||
            (lp as any).rejectReason !== rejectReason ||
            lp.marketStatus !== nextMarketStatus
          ) {
            await tenantStorage.applyRemoteProduct({
              ...lp,
              inMarket: true,
              marketStatus: nextMarketStatus,
              isMarketplaceApproved: isApproved,
              ...(rejectReason ? { rejectReason } : {}),
            } as any);
            pulled++;
          }
        }
      } else if (rp) {
        // If already in marketplace remotely, reconcile remote status back cleanly
        const isApproved = rp.status === 'approved';
        const nextMarketStatus = (rp.status === 'approved' || rp.status === 'rejected' ? rp.status : 'pending_approval') as 'approved' | 'rejected' | 'pending_approval';
        if (lp.marketStatus !== nextMarketStatus || lp.isMarketplaceApproved !== isApproved || !lp.inMarket) {
          await tenantStorage.applyRemoteProduct({
            ...lp,
            inMarket: true,
            marketStatus: nextMarketStatus,
            isMarketplaceApproved: isApproved,
          } as any);
          pulled++;
        }
      }
    }

    // 2b. Recover any remote marketplace_products items missing locally in Dexie
    for (const rp of remoteStoreProds) {
      if (!localMap.has(rp.id)) {
        const recovered: SavedProductRecord = {
          id: rp.id,
          tenantId: workshopId,
          workshopId: cloudWorkshopId,
          productName: rp.product_name || rp.productName || 'مشغولة يدوية',
          category: (rp.category as any) || 'macrame',
          craftName: rp.craft_name || rp.craftName || rp.category,
          decorCategory: (rp.decor_category as any) || 'all',
          costPrice: Number(rp.cost_price ?? rp.costPrice ?? 0),
          retailPrice: Number(rp.retail_price ?? rp.retailPrice ?? rp.store_price ?? 0),
          wholesalePrice: Number(rp.wholesale_price ?? rp.wholesalePrice ?? 0),
          storePrice: Number(rp.store_price ?? rp.storePrice ?? rp.retail_price ?? 0),
          currentStock: Number(rp.current_stock ?? rp.currentStock ?? 1),
          imageUrl: rp.image_url || rp.imageUrl || undefined,
          storeDescription: rp.store_description || rp.storeDescription || '',
          availableColors: rp.available_colors || [],
          availableSizes: rp.available_sizes || [],
          isCatalogVisible: true,
          inStore: true,
          isPublishedInStore: rp.status !== 'rejected',
          inMarket: true,
          marketStatus: rp.status === 'approved' ? 'approved' : rp.status === 'rejected' ? 'rejected' : 'pending_approval',
          isMarketplaceApproved: rp.status === 'approved',
          isActive: true,
          input: {} as any,
          output: {
            baseStrandsCount: 0,
            workingCordsCount: 0,
            singleStrandLengthCm: 0,
            totalYarnLengthMeters: 0,
            totalWeightKg: 0,
            totalWeightGrams: 0,
            finalSellingPrice: Number(rp.store_price ?? rp.retail_price ?? 0),
          } as any,
          createdAt: typeof rp.created_at === 'number' ? rp.created_at : Date.parse(String(rp.created_at || '')) || Date.now(),
          updatedAt: typeof rp.updated_at === 'number' ? rp.updated_at : Date.parse(String(rp.updated_at || '')) || Date.now(),
        };
        await tenantStorage.applyRemoteProduct(recovered);
        pulled++;
      }
    }
  } catch (err) {
    recordSyncError(workshopId, err);
  }

  // 3. Flush queued offline mutations (including any fallback marketplace_publish mutations)
  await flushOfflineMutations().catch(() => {});

  if (pulled > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PRODUCTS_PULLED_EVENT, { detail: { workshopId, changed: pulled } }));
    window.dispatchEvent(new CustomEvent('alshams_products_changed', { detail: { tenantId: workshopId, workshopId } }));
  }

  const pendingRemaining = pendingCount(workshopId) + getPendingOfflineMutationsCount(workshopId);
  return { pushedCatalog, pushedStore, pulled, pendingRemaining };
}

export function startProductSync(rawWorkshopId: string): () => void {
  if (!rawWorkshopId || typeof window === 'undefined') return () => {};
  let activeWorkshopId = getCachedCurrentWorkshopId(rawWorkshopId) || rawWorkshopId;
  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  let fullTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const pushSoon = (ms = 2000) => {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => flushProductSync(activeWorkshopId).catch(() => {}), ms);
  };

  const syncSoon = (ms = 500) => {
    clearTimeout(fullTimer);
    fullTimer = setTimeout(() => syncProductsNow(activeWorkshopId).catch(() => {}), ms);
  };

  const onDirty = (e: Event) => {
    const d = (e as CustomEvent).detail;
    if (!d?.workshopId || d.workshopId === activeWorkshopId || d.workshopId === rawWorkshopId) pushSoon();
  };

  const onOnline = () => syncSoon(500);
  const onOffline = () => emitSyncStatus(activeWorkshopId, 'offline', pendingCount(activeWorkshopId));
  const onVisible = () => {
    if (document.visibilityState === 'visible') syncSoon(500);
  };

  window.addEventListener(PRODUCTS_DIRTY_EVENT, onDirty);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);

  let tick = 0;
  const interval = setInterval(() => {
    tick++;
    if (pendingCount(activeWorkshopId) > 0) flushProductSync(activeWorkshopId).catch(() => {});
    if (tick % 2 === 0 && document.visibilityState === 'visible') pullProductsFromCloud(activeWorkshopId).catch(() => {});
  }, 30_000);

  const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') syncSoon(500);
    // Ignore TOKEN_REFRESHED entirely to avoid product sync loops on silent token renewal.
  });

  let channel: any = null;
  getCurrentWorkshopId(rawWorkshopId)
    .then((canonicalWorkshopId) => {
      if (disposed || !canonicalWorkshopId) return;
      activeWorkshopId = canonicalWorkshopId;
      try {
        const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        channel = supabase
          .channel(`products-sync-${canonicalWorkshopId}-${uniqueSuffix}`)
          .on(
            'postgres_changes' as any,
            { event: '*', schema: 'public', table: 'products', filter: `workshop_id=eq.${canonicalWorkshopId}` },
            () => {
              clearTimeout(fullTimer);
              fullTimer = setTimeout(() => pullProductsFromCloud(activeWorkshopId).catch(() => {}), 1000);
            }
          )
          .subscribe();
      } catch {
        // Realtime optional; periodic polling remains active
      }
    })
    .catch(() => {});

  const initTimer = setTimeout(() => {
    getCurrentWorkshopId(rawWorkshopId)
      .then((wid) => {
        if (wid) activeWorkshopId = wid;
        return pullProductsFromCloud(activeWorkshopId);
      })
      .catch(() => 0)
      .then(() => enqueueExistingOnce(activeWorkshopId))
      .catch(() => {})
      .finally(() => pushSoon(300));
  }, 3000);

  return () => {
    disposed = true;
    clearTimeout(initTimer);
    clearTimeout(pushTimer);
    clearTimeout(fullTimer);
    clearInterval(interval);
    window.removeEventListener(PRODUCTS_DIRTY_EVENT, onDirty);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    document.removeEventListener('visibilitychange', onVisible);
    authSub?.subscription?.unsubscribe();
    if (channel) supabase.removeChannel(channel).catch(() => {});
  };
}
