import { supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REAL_WORKSHOP_ID_CACHE_KEY = 'alshams_real_workshop_id_by_uid_v1';
const MIGRATION_FLAG_PREFIX = 'alshams_ws_key_migrated_v1_';

const SENTINEL_IDS = new Set([
  '',
  'workshop_demo',
  '00000000-0000-0000-0000-000000000000',
  'ALL_WORKSHOPS',
  'central',
  'default',
]);

const realWorkshopIdMemCache = new Map<string, { id: string; ts: number }>();
const realWorkshopIdInFlight = new Map<string, Promise<string | null>>();
const migrationRunningOrDone = new Set<string>();

type DexieMigratorFn = (oldId: string, newId: string) => Promise<void>;
let dexieMigrator: DexieMigratorFn | null = null;
const pendingDexieMigrations = new Map<string, { oldId: string; newId: string }>();

function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(String(value).trim()));
}

function withFastTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function readRealWorkshopCache(): Record<string, string> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = localStorage.getItem(REAL_WORKSHOP_ID_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readLocalProfileSafe(): Partial<UserProfile> | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('alshams_profile');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function selectBestMatchingWorkshopRow(rows: any[], authUser: any): any | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  if (rows.length === 1) return rows[0];
  const metaWid = String(authUser?.user_metadata?.workshop_id || authUser?.user_metadata?.workshopId || '').trim();
  if (metaWid) {
    const byMeta = rows.find((r) => String(r?.id || '').trim() === metaWid);
    if (byMeta) return byMeta;
  }
  const authUid = String(authUser?.id || '').trim();
  const nonAuth = rows.find((r) => r?.id && String(r.id).trim() !== authUid);
  return nonAuth || rows[0];
}

function writeRealWorkshopCache(uid: string, workshopId: string): void {
  const cleanUid = String(uid || '').trim();
  const cleanWid = String(workshopId || '').trim();
  if (!cleanUid || !cleanWid || cleanUid === cleanWid || !isUuid(cleanWid)) return;
  realWorkshopIdMemCache.set(cleanUid, { id: cleanWid, ts: Date.now() });
  try {
    if (typeof window === 'undefined') return;
    const map = readRealWorkshopCache();
    if (map[cleanUid] !== cleanWid) {
      map[cleanUid] = cleanWid;
      localStorage.setItem(REAL_WORKSHOP_ID_CACHE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Registers the IndexedDB (Dexie) re-key migrator without introducing circular imports.
 */
export function registerDexieWorkshopKeyMigrator(fn: DexieMigratorFn): void {
  dexieMigrator = fn;
  if (pendingDexieMigrations.size > 0) {
    const queued = Array.from(pendingDexieMigrations.values());
    pendingDexieMigrations.clear();
    for (const item of queued) {
      fn(item.oldId, item.newId).catch(() => {});
    }
  }
}

/**
 * One-time idempotent migration & invalidation of localStorage, sessionStorage,
 * sync queues, and IndexedDB (Dexie) entries previously keyed by `profiles.id` (`oldId`)
 * so everything is keyed exclusively by `workshops.id` (`realWorkshopId`).
 */
export async function migrateWorkshopKeyCachesOnce(
  oldId: string,
  realWorkshopId: string
): Promise<void> {
  const cleanOld = String(oldId || '').trim();
  const cleanNew = String(realWorkshopId || '').trim();
  if (
    !cleanOld ||
    !cleanNew ||
    cleanOld === cleanNew ||
    SENTINEL_IDS.has(cleanOld) ||
    SENTINEL_IDS.has(cleanNew) ||
    !isUuid(cleanNew)
  ) {
    return;
  }

  const pairKey = `${cleanOld}_${cleanNew}`;
  if (migrationRunningOrDone.has(pairKey)) return;

  const flagKey = `${MIGRATION_FLAG_PREFIX}${pairKey}`;
  if (typeof window !== 'undefined') {
    try {
      if (localStorage.getItem(flagKey)) {
        migrationRunningOrDone.add(pairKey);
        return;
      }
    } catch {
      // continue
    }
  }

  migrationRunningOrDone.add(pairKey);

  if (typeof window !== 'undefined') {
    // 1. Re-key per-workshop localStorage caches (keep target if already populated, remove old key)
    const MIGRATE_PREFIXES = [
      'alshams_units_cache_',
      'alshams_suppliers_cache_',
      'alshams_customers_cache_',
      'alshams_materials_cache_',
      'alshams_invoices_cache_',
      'alshams_mat_stock_',
      'alshams_mat_categories_',
      'alshams_mat_cat_map_',
      'alshams_mat_brands_',
      'alshams_catalog_cat_order_',
      'alshams_catalog_prod_order_',
      'alshams_custom_prod_categories_',
      'alshams_alerted_order_ids_',
      'alshams_store_layout_',
      'alshams_artisan_store_cfg_',
    ];

    for (const prefix of MIGRATE_PREFIXES) {
      try {
        const oldKey = `${prefix}${cleanOld}`;
        const newKey = `${prefix}${cleanNew}`;
        const oldVal = localStorage.getItem(oldKey);
        if (oldVal !== null) {
          const existingNew = localStorage.getItem(newKey);
          if (!existingNew || existingNew === '[]' || existingNew === '{}') {
            localStorage.setItem(newKey, oldVal);
          }
          localStorage.removeItem(oldKey);
        }
      } catch {
        // ignore storage errors
      }
    }

    // 2. Invalidate stale sync cursors / hydration timestamps under old key & force fresh pull on new key once
    const INVALIDATE_KEYS = [
      `alshams_hydrated_ts_${cleanOld}`,
      `alshams_hydrated_ts_${cleanNew}`,
      `alshams_products_pull_cursor_${cleanOld}`,
      `alshams_products_pull_cursor_${cleanNew}`,
      `alshams_products_backfilled_v2_${cleanOld}`,
    ];
    for (const k of INVALIDATE_KEYS) {
      try {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      } catch {
        // ignore
      }
    }

    // 3. Re-key products sync outbox & error map
    try {
      const rawBox = localStorage.getItem('alshams_products_outbox_v1');
      if (rawBox) {
        const box = JSON.parse(rawBox);
        if (box && typeof box === 'object' && box[cleanOld]) {
          box[cleanNew] = { ...(box[cleanOld] || {}), ...(box[cleanNew] || {}) };
          delete box[cleanOld];
          localStorage.setItem('alshams_products_outbox_v1', JSON.stringify(box));
        }
      }
    } catch {
      // ignore
    }

    try {
      const rawErr = localStorage.getItem('alshams_products_sync_error_v1');
      if (rawErr) {
        const errMap = JSON.parse(rawErr);
        if (errMap && typeof errMap === 'object' && errMap[cleanOld]) {
          if (!errMap[cleanNew]) errMap[cleanNew] = errMap[cleanOld];
          delete errMap[cleanOld];
          localStorage.setItem('alshams_products_sync_error_v1', JSON.stringify(errMap));
        }
      }
    } catch {
      // ignore
    }

    // 4. Re-key offline mutation queue entries (both legacy v1 and scoped v2:*)
    try {
      const queueKeys: string[] = ['alshams_offline_mutations_v1'];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('alshams_offline_mutations_v2:')) {
          queueKeys.push(k);
        }
      }
      for (const qk of queueKeys) {
        const rawQueue = localStorage.getItem(qk);
        if (!rawQueue) continue;
        const queue = JSON.parse(rawQueue);
        if (!Array.isArray(queue)) continue;
        let changed = false;
        const nextQueue = queue.map((m: any) => {
          if (!m || typeof m !== 'object' || m.type === 'order_create') return m;
          const hitWid = m.workshopId === cleanOld;
          const hitPayloadSnake = m.payload && m.payload.workshop_id === cleanOld;
          const hitPayloadCamel = m.payload && m.payload.workshopId === cleanOld;
          if (hitWid || hitPayloadSnake || hitPayloadCamel) {
            changed = true;
            return {
              ...m,
              workshopId: hitWid ? cleanNew : m.workshopId,
              payload:
                hitPayloadSnake || hitPayloadCamel
                  ? {
                      ...m.payload,
                      ...(hitPayloadSnake ? { workshop_id: cleanNew } : {}),
                      ...(hitPayloadCamel ? { workshopId: cleanNew } : {}),
                    }
                  : m.payload,
            };
          }
          return m;
        });
        if (changed) {
          localStorage.setItem(qk, JSON.stringify(nextQueue));
        }
      }
    } catch {
      // ignore
    }

    // 5. Re-key store coupons & bundles indices
    for (const idxKey of ['alshams_artisan_store_coupons_index', 'alshams_artisan_store_bundles_index']) {
      try {
        const rawIdx = localStorage.getItem(idxKey);
        if (rawIdx) {
          const parsed = JSON.parse(rawIdx);
          if (parsed && typeof parsed === 'object' && parsed[cleanOld] !== undefined) {
            if (parsed[cleanNew] === undefined) parsed[cleanNew] = parsed[cleanOld];
            delete parsed[cleanOld];
            localStorage.setItem(idxKey, JSON.stringify(parsed));
          }
        }
      } catch {
        // ignore
      }
    }

    // 6. Normalize cached alshams_profile if it was stored under oldId (profiles.id)
    try {
      const rawProf = localStorage.getItem('alshams_profile');
      if (rawProf) {
        const prof = JSON.parse(rawProf);
        if (
          prof &&
          typeof prof === 'object' &&
          (prof.id === cleanOld || prof.workshopId === cleanOld || prof.tenantId === cleanOld)
        ) {
          prof.ownerUid = prof.ownerUid || cleanOld;
          prof.id = cleanNew;
          prof.workshopId = cleanNew;
          prof.tenantId = cleanNew;
          localStorage.setItem('alshams_profile', JSON.stringify(prof));
        }
      }
    } catch {
      // ignore
    }
  }

  // 7. Re-key IndexedDB (Dexie) records from oldId -> realWorkshopId
  if (dexieMigrator) {
    try {
      await dexieMigrator(cleanOld, cleanNew);
    } catch {
      // non-fatal
    }
  } else {
    pendingDexieMigrations.set(pairKey, { oldId: cleanOld, newId: cleanNew });
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(flagKey, String(Date.now()));
      window.dispatchEvent(
        new CustomEvent('alshams_workshop_key_migrated', {
          detail: { oldId: cleanOld, workshopId: cleanNew },
        })
      );
      window.dispatchEvent(
        new CustomEvent('alshams_products_changed', {
          detail: { tenantId: cleanNew, workshopId: cleanNew },
        })
      );
    } catch {
      // ignore
    }
  }
}

/**
 * Records a verified `ownerUid -> workshops.id` mapping and triggers one-time cache migration.
 */
export function recordRealWorkshopMapping(ownerUid?: string | null, workshopId?: string | null): void {
  const cleanUid = String(ownerUid || '').trim();
  const cleanWid = String(workshopId || '').trim();
  if (!cleanUid || !cleanWid || cleanUid === cleanWid || !isUuid(cleanWid)) return;
  writeRealWorkshopCache(cleanUid, cleanWid);
  migrateWorkshopKeyCachesOnce(cleanUid, cleanWid).catch(() => {});
}

/**
 * Resolves the canonical `workshops.id` (uuid) for ALL Supabase reads, writes, RPCs,
 * Dexie queries, and cache keys.
 * Guarantees `workshop_id` is ALWAYS the real `workshops.id` and NEVER `profiles.id` / `auth.uid()`
 * whenever a workshop row exists for the authenticated user.
 */
export async function resolveRealWorkshopId(
  candidateWorkshopId?: string | null,
  profile?: Partial<UserProfile> | null
): Promise<string> {
  const cleanCandidate = String(candidateWorkshopId || '').trim();
  if (cleanCandidate && SENTINEL_IDS.has(cleanCandidate)) {
    return cleanCandidate;
  }

  const effectiveProfile = profile || readLocalProfileSafe();
  const profileWorkshopId = String(effectiveProfile?.workshopId || '').trim();
  const profileTenantId = String(effectiveProfile?.tenantId || '').trim();
  const profileOwnerUid = String(effectiveProfile?.ownerUid || '').trim();

  let authUser: any = null;
  try {
    const { data } = await supabase.auth.getSession();
    authUser = data?.session?.user || null;
  } catch {
    // ignore
  }

  const authUid = String(authUser?.id || profileOwnerUid || '').trim();

  // Super Admins editing/viewing another workshop keep the explicit target workshop UUID
  const isAdminRole = effectiveProfile?.role === 'superadmin' || effectiveProfile?.role === 'admin';
  if (
    isAdminRole &&
    cleanCandidate &&
    isUuid(cleanCandidate) &&
    cleanCandidate !== authUid &&
    !SENTINEL_IDS.has(cleanCandidate)
  ) {
    return cleanCandidate;
  }

  if (authUid && isUuid(authUid)) {
    const mem = realWorkshopIdMemCache.get(authUid);
    if (mem && Date.now() - mem.ts < 5 * 60_000 && isUuid(mem.id)) {
      if (cleanCandidate && cleanCandidate !== mem.id && cleanCandidate === authUid) {
        migrateWorkshopKeyCachesOnce(authUid, mem.id).catch(() => {});
      }
      return mem.id;
    }

    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!offline && authUser) {
      let lookup = realWorkshopIdInFlight.get(authUid);
      if (!lookup) {
        lookup = (async (): Promise<string | null> => {
          try {
            const wsPrimary = await withFastTimeout(
              Promise.resolve(
                supabase
                  .from('workshops')
                  .select('id')
                  .or(`owner_id.eq.${authUid},owner_uid.eq.${authUid}`)
                  .order('created_at', { ascending: true })
                  .limit(3)
              ),
              4500,
              { data: null, error: null } as any
            );
            const best = selectBestMatchingWorkshopRow(wsPrimary?.data || [], authUser);
            if (best?.id && isUuid(best.id)) {
              writeRealWorkshopCache(authUid, best.id);
              return best.id;
            }

            const email = String(authUser.email || effectiveProfile?.email || '').trim();
            if (email) {
              const wsByEmail = await withFastTimeout(
                Promise.resolve(
                  supabase
                    .from('workshops')
                    .select('id')
                    .ilike('email', email)
                    .order('created_at', { ascending: true })
                    .limit(2)
                ),
                4000,
                { data: null, error: null } as any
              );
              const byEmailBest = selectBestMatchingWorkshopRow(wsByEmail?.data || [], authUser);
              if (byEmailBest?.id && isUuid(byEmailBest.id)) {
                writeRealWorkshopCache(authUid, byEmailBest.id);
                return byEmailBest.id;
              }
            }

            const profRes = await withFastTimeout(
              Promise.resolve(
                supabase
                  .from('profiles')
                  .select('workshop_id')
                  .eq('id', authUid)
                  .maybeSingle()
              ),
              3500,
              { data: null, error: null } as any
            );
            const profWid = String(profRes?.data?.workshop_id || '').trim();
            if (profWid && isUuid(profWid) && profWid !== authUid) {
              writeRealWorkshopCache(authUid, profWid);
              return profWid;
            }
          } catch {
            // ignore transient lookup failures
          }
          return null;
        })().finally(() => {
          realWorkshopIdInFlight.delete(authUid);
        });
        realWorkshopIdInFlight.set(authUid, lookup);
      }

      const resolved = await lookup;
      if (resolved && isUuid(resolved)) {
        if (resolved !== authUid) {
          await migrateWorkshopKeyCachesOnce(authUid, resolved);
        }
        return resolved;
      }
    }

    const stored = readRealWorkshopCache()[authUid];
    if (stored && isUuid(stored) && stored !== authUid) {
      realWorkshopIdMemCache.set(authUid, { id: stored, ts: Date.now() });
      await migrateWorkshopKeyCachesOnce(authUid, stored);
      return stored;
    }
  }

  // If candidate itself is mapped as an authUid in localStorage cache, resolve it immediately
  if (cleanCandidate) {
    const cachedByCandidate = readRealWorkshopCache()[cleanCandidate];
    if (cachedByCandidate && isUuid(cachedByCandidate) && cachedByCandidate !== cleanCandidate) {
      await migrateWorkshopKeyCachesOnce(cleanCandidate, cachedByCandidate);
      return cachedByCandidate;
    }
  }

  const nonAuthPreferred = [profileWorkshopId, profileTenantId, cleanCandidate].find(
    (v) => v && isUuid(v) && v !== authUid && !SENTINEL_IDS.has(v)
  );
  if (nonAuthPreferred) {
    if (authUid && isUuid(authUid) && nonAuthPreferred !== authUid) {
      writeRealWorkshopCache(authUid, nonAuthPreferred);
      await migrateWorkshopKeyCachesOnce(authUid, nonAuthPreferred);
    }
    return nonAuthPreferred;
  }

  return (
    profileWorkshopId ||
    profileTenantId ||
    cleanCandidate ||
    String(effectiveProfile?.id || '').trim()
  );
}

/**
 * Single canonical helper for EVERY read and write path.
 * Accepts either a `UserProfile` (or partial profile), a candidate workshop ID string, or nothing.
 * Always resolves to `workshops.id` (uuid) via `resolveRealWorkshopId()`.
 */
export async function getCurrentWorkshopId(
  profileOrCandidate?: Partial<UserProfile> | string | null
): Promise<string> {
  if (typeof profileOrCandidate === 'string') {
    return resolveRealWorkshopId(profileOrCandidate, null);
  }
  const prof = profileOrCandidate || readLocalProfileSafe();
  const candidate = String(prof?.workshopId || prof?.tenantId || prof?.id || '').trim();
  return resolveRealWorkshopId(candidate, prof);
}

/**
 * Synchronous accessor backed by the `resolveRealWorkshopId()` cache.
 * Use ONLY where async is impossible (e.g. initial React state or sync localStorage helpers).
 * Maps any known `profiles.id` / `auth.uid()` straight to its cached `workshops.id` uuid.
 */
export function getCachedCurrentWorkshopId(
  profileOrCandidate?: Partial<UserProfile> | string | null
): string {
  const localProf = readLocalProfileSafe();
  const isString = typeof profileOrCandidate === 'string';
  const prof = isString ? localProf : (profileOrCandidate || localProf);
  const candidate = isString
    ? String(profileOrCandidate || '').trim()
    : String(prof?.workshopId || prof?.tenantId || prof?.id || '').trim();

  if (candidate && SENTINEL_IDS.has(candidate)) {
    return candidate;
  }

  const ownerUid = String(prof?.ownerUid || localProf?.ownerUid || '').trim();
  const isAdminRole = prof?.role === 'superadmin' || prof?.role === 'admin';

  // Super Admin inspecting a specific different workshop UUID
  if (isAdminRole && candidate && isUuid(candidate) && candidate !== ownerUid && !SENTINEL_IDS.has(candidate)) {
    return candidate;
  }

  const cache = readRealWorkshopCache();

  // Direct lookup if candidate is an authUid / profiles.id
  if (candidate) {
    const memHit = realWorkshopIdMemCache.get(candidate);
    if (memHit?.id && isUuid(memHit.id) && memHit.id !== candidate) {
      return memHit.id;
    }
    const storedHit = cache[candidate];
    if (storedHit && isUuid(storedHit) && storedHit !== candidate) {
      return storedHit;
    }
  }

  // Lookup by known ownerUid
  if (ownerUid) {
    const memHit = realWorkshopIdMemCache.get(ownerUid);
    if (memHit?.id && isUuid(memHit.id) && memHit.id !== ownerUid) {
      return memHit.id;
    }
    const storedHit = cache[ownerUid];
    if (storedHit && isUuid(storedHit) && storedHit !== ownerUid) {
      return storedHit;
    }
  }

  // Prefer any non-ownerUid UUID on the profile
  const preferred = [
    String(prof?.workshopId || '').trim(),
    String(prof?.tenantId || '').trim(),
    candidate,
  ].find((v) => v && isUuid(v) && v !== ownerUid && !SENTINEL_IDS.has(v));

  if (preferred) return preferred;

  return candidate || String(prof?.id || '').trim();
}
