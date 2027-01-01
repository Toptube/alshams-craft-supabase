import { supabase } from '../lib/supabase';
import { UserProfile, Gender, getDefaultFamilyNickname } from '../types';
import { enqueueOfflineMutation, getOfflineMutations } from './offlineMutationQueue';

export interface SupabaseErrorResult {
  code: string;
  message: string;
  arabicMessage: string;
  details?: any;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(String(value).trim()));
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isNetworkOrOfflineError(err: any): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('fetcherror') ||
    msg.includes('load failed') ||
    msg.includes('connection refused') ||
    msg.includes('timeout')
  );
}

function readLocalCache<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCache<T>(key: string, items: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota warnings
  }
}

/**
 * Converts a string from camelCase to snake_case
 */
export function camelToSnake(str: string): string {
  return str.replace(/([A-Z])/g, '_$1').toLowerCase();
}

/**
 * Converts a string from snake_case to camelCase
 */
export function snakeToCamel(str: string): string {
  return str.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

/**
 * Converts object keys from camelCase to snake_case
 */
export function keysToSnake<T = any>(obj: any): T {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => keysToSnake(item)) as any;
  }
  if (typeof obj === 'object' && obj.constructor === Object) {
    const newObj: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      newObj[camelToSnake(key)] = keysToSnake(obj[key]);
    }
    return newObj as T;
  }
  return obj;
}

/**
 * Converts object keys from snake_case to camelCase
 */
export function keysToCamel<T = any>(obj: any): T {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => keysToCamel(item)) as any;
  }
  if (typeof obj === 'object' && obj.constructor === Object) {
    const newObj: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      newObj[snakeToCamel(key)] = keysToCamel(obj[key]);
    }
    return newObj as T;
  }
  return obj;
}

/**
 * Translates Supabase / Postgres errors into accurate, clear Arabic messages with error code
 */
export function getArabicSupabaseError(error: any): SupabaseErrorResult {
  if (!error) {
    return {
      code: 'UNKNOWN_ERROR',
      message: 'Unknown error occurred',
      arabicMessage: 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.',
    };
  }

  const rawMessage: string = error.message || error.error_description || String(error);
  const code: string = String(error.code || error.status || 'ERROR');
  const lowerMsg = rawMessage.toLowerCase();

  let arabicMessage = '';

  // Auth / JWT / 401 (Genuine expired/missing session)
  if (
    code === '401' ||
    code === 'PGRST301' ||
    code === 'NO_SESSION' ||
    lowerMsg.includes('jwt') ||
    lowerMsg.includes('token') ||
    lowerMsg.includes('expired') ||
    lowerMsg.includes('unauthorized')
  ) {
    arabicMessage = 'انتهت جلسة الدخول، يرجى تسجيل الخروج ثم تسجيل الدخول من جديد';
  } else if (
    code === '42501' ||
    lowerMsg.includes('row-level security') ||
    lowerMsg.includes('permission denied')
  ) {
    arabicMessage = 'تعذر الحفظ بسبب عدم تطابق صلاحية الورشة في قاعدة البيانات (RLS)؛ يرجى تحديث الصفحة أو إعادة تسجيل الدخول';
  } else if (
    code === '22P02' ||
    lowerMsg.includes('invalid input syntax for type uuid')
  ) {
    arabicMessage = 'صيغة المعرف (UUID) غير متوافقة مع جدول قاعدة البيانات';
  } else if (
    code === '23502' ||
    lowerMsg.includes('null value in column')
  ) {
    arabicMessage = 'بعض الحقول الأساسية مطلوبة ولا يمكن تركها فارغة';
  } else if (
    code === 'PGRST204' ||
    lowerMsg.includes('could not find the')
  ) {
    arabicMessage = 'يوجد حقل غير متطابق مع أعمدة الجدول في قاعدة البيانات';
  } else if (
    code === '23503' ||
    lowerMsg.includes('foreign key') ||
    lowerMsg.includes('violates foreign key constraint')
  ) {
    arabicMessage = 'لا يمكن إتمام العملية لارتباط السجل بوحدة قياس أو مورد أو بيانات غير موجودة في السحابة';
  } else if (
    lowerMsg.includes('already registered') ||
    lowerMsg.includes('user_already_exists')
  ) {
    arabicMessage = 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول بدلاً من فتح ورشة جديدة.';
  } else if (code === 'P0001') {
    arabicMessage = rawMessage;
  } else if (
    code === '23505' ||
    lowerMsg.includes('unique constraint') ||
    lowerMsg.includes('duplicate key')
  ) {
    arabicMessage = 'هذا الاسم مستخدم بالفعل';
  } else if (
    lowerMsg.includes('invalid login credentials') ||
    lowerMsg.includes('invalid_credentials') ||
    lowerMsg.includes('invalid email or password')
  ) {
    arabicMessage = 'البريد الإلكتروني أو كلمة المرور غير صحيحة. يرجى التأكد من البيانات والمحاولة مجدداً.';
  } else if (
    lowerMsg.includes('password should be at least') ||
    lowerMsg.includes('weak_password') ||
    lowerMsg.includes('password is too short')
  ) {
    arabicMessage = 'كلمة المرور قصيرة جداً؛ يجب ألا تقل عن 6 أحرف أو أرقام.';
  } else if (
    lowerMsg.includes('rate limit') ||
    lowerMsg.includes('over_request_rate_limit') ||
    lowerMsg.includes('over_email_send_rate_limit') ||
    lowerMsg.includes('too many requests') ||
    code === '429'
  ) {
    arabicMessage = 'تم تجاوز عدد المحاولات المسموح بها مؤقتاً، يرجى الانتظار دقيقة ثم المحاولة مجدداً.';
  } else if (
    lowerMsg.includes('error sending recovery email') ||
    lowerMsg.includes('error sending confirmation email') ||
    lowerMsg.includes('smtp') ||
    (code === '500' && lowerMsg.includes('email')) ||
    lowerMsg.includes('unexpected_failure')
  ) {
    arabicMessage =
      'تعذر إرسال رسالة استعادة كلمة المرور من خادم البريد (تأكد من تفعيل وضبط إعدادات Custom SMTP في لوحة تحكم Supabase أولاً).';
  } else if (
    lowerMsg.includes('unsupported provider') ||
    lowerMsg.includes('provider is not enabled')
  ) {
    arabicMessage =
      'تسجيل الدخول عبر Google غير مفعّل حالياً في إعدادات Supabase (Authentication → Providers → Google).';
  } else if (lowerMsg.includes('redirect_uri_mismatch')) {
    arabicMessage =
      'رابط إعادة التوجيه (Redirect URI) غير متطابق في إعدادات Google Cloud أو Supabase.';
  } else if (
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('connection refused')
  ) {
    arabicMessage = 'تعذر الاتصال بالخادم، يرجى التحقق من اتصال الإنترنت وإعادة المحاولة.';
  } else if (lowerMsg.includes('user not found') || lowerMsg.includes('email not found')) {
    arabicMessage = 'لم يتم العثور على حساب بهذا البريد الإلكتروني. يرجى التحقق من البريد أو فتح ورشة جديدة.';
  } else if (lowerMsg.includes('suspended') || lowerMsg.includes('inactive')) {
    arabicMessage = 'حسابك موقوف مؤقتاً، تواصل مع الدعم.';
  } else {
    arabicMessage = `خطأ (${code}): ${rawMessage}`;
  }

  // Append error code if helpful and not already present
  if (code && code !== 'ERROR' && code !== 'UNKNOWN_ERROR' && !arabicMessage.includes(code)) {
    arabicMessage = `${arabicMessage} (كود: ${code})`;
  }

  return {
    code,
    message: rawMessage,
    arabicMessage,
    details: error,
  };
}

// -------------------------------------------------------------
// Generic CRUD operations: direct queries without getActiveSession() overhead
// -------------------------------------------------------------

export interface QueryOptions {
  columns?: string;
  filters?: Record<string, any>;
  orderBy?: { column: string; ascending?: boolean };
  limit?: number;
}

/**
 * Generic SELECT executed directly via Supabase client
 */
export async function supabaseSelect<T = any>(
  table: string,
  options: QueryOptions = {}
): Promise<{ data: T[]; error: SupabaseErrorResult | null }> {
  try {
    let query = supabase.from(table).select(options.columns || '*');

    if (options.filters) {
      for (const [key, val] of Object.entries(options.filters)) {
        const snakeKey = camelToSnake(key);
        query = query.eq(snakeKey, val);
      }
    }

    if (options.orderBy) {
      query = query.order(camelToSnake(options.orderBy.column), {
        ascending: options.orderBy.ascending !== false,
      });
    }

    if (options.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;

    if (error) {
      return { data: [], error: getArabicSupabaseError(error) };
    }

    const camelData = data ? keysToCamel<T[]>(data) : [];
    return { data: camelData, error: null };
  } catch (err: any) {
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

/**
 * Generic INSERT executed directly via Supabase client
 */
export async function supabaseInsert<T = any>(
  table: string,
  record: any
): Promise<{ data: T | null; error: SupabaseErrorResult | null }> {
  try {
    const snakeRecord = keysToSnake(record);
    const { data, error } = await supabase.from(table).insert(snakeRecord).select().single();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    return { data: keysToCamel<T>(data), error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

/**
 * Generic UPDATE executed directly via Supabase client
 */
export async function supabaseUpdate<T = any>(
  table: string,
  match: Record<string, any>,
  updates: any
): Promise<{ data: T | null; error: SupabaseErrorResult | null }> {
  try {
    const snakeUpdates = keysToSnake(updates);
    let query = supabase.from(table).update(snakeUpdates);

    for (const [key, val] of Object.entries(match)) {
      query = query.eq(camelToSnake(key), val);
    }

    const { data, error } = await query.select().maybeSingle();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    return { data: data ? keysToCamel<T>(data) : null, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

/**
 * Generic REMOVE executed directly via Supabase client
 */
export async function supabaseRemove(
  table: string,
  match: Record<string, any>
): Promise<{ success: boolean; error: SupabaseErrorResult | null }> {
  try {
    let query = supabase.from(table).delete();

    for (const [key, val] of Object.entries(match)) {
      query = query.eq(camelToSnake(key), val);
    }

    const { error } = await query;

    if (error) {
      return { success: false, error: getArabicSupabaseError(error) };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: getArabicSupabaseError(err) };
  }
}

// -------------------------------------------------------------
// Workshops-specific domain operations
// -------------------------------------------------------------

export interface RawSupabaseWorkshop {
  id: string;
  user_id?: string;
  owner_id?: string;
  brand_name: string;
  artist_name: string;
  gender: 'male' | 'female';
  family_name?: string;
  country?: string;
  currency?: string;
  phone?: string;
  selected_crafts?: string[];
  settings?: any;
  logo_data?: string;
  welcome_shown?: boolean;
  status?: string;
  created_at?: string;
  updated_at?: string;
  email?: string;
  role?: string;
}

/**
 * Maps a row from `workshops` table to the app's `UserProfile`
 */
export function mapWorkshopRowToUserProfile(rawRow: any, userEmail?: string): UserProfile {
  const row = rawRow && typeof rawRow === 'object' ? rawRow : {};
  const gdr: Gender = row.gender === 'male' ? 'male' : 'female';
  const artist = row.artist_name || 'فنان';
  const family = row.family_name || getDefaultFamilyNickname(artist, gdr);
  const brand = row.brand_name || 'ورشة الشمس';

  const mappedOwnerUid = row.owner_id || row.owner_uid || row.user_id || row.id || '';
  if (row.id && mappedOwnerUid && row.id !== mappedOwnerUid && isValidUuid(row.id)) {
    writeRealWorkshopCache(mappedOwnerUid, row.id);
  }

  return {
    id: row.id || '',
    workshopId: row.id || '',
    tenantId: row.id || '',
    ownerUid: mappedOwnerUid,
    email: userEmail || row.email || '',
    brandName: brand,
    artistName: artist,
    gender: gdr,
    familyNickname: family,
    country: row.country || 'جمهورية مصر العربية',
    currency: row.currency || 'EGP',
    currencySymbol: row.currency_symbol || (row.currency === 'EGP' ? 'ج.م' : row.currency || 'ج.م'),
    phoneNumber: row.phone || row.phone_number || '',
    address: row.address || row.settings?.address || '',
    selectedCrafts: Array.isArray(row.selected_crafts) && row.selected_crafts.length > 0
      ? row.selected_crafts
      : ['macrame'],
    defaultVatPercent: row.default_vat_percent ?? 14,
    showTaxInfoOnInvoice: false,
    logoBase64: row.logo_data || row.logo_url || '',
    logoUrl: row.logo_data || row.logo_url || '',
    welcomeShown: Boolean(row.welcome_shown),
    role: row.role || 'artisan',
    isFrozen: Boolean(row.is_frozen || row.status === 'suspended' || row.status === 'banned'),
    frozenReason: row.suspended_reason || row.suspension_reason || row.frozen_reason || (row.status === 'suspended' || row.status === 'banned' ? 'حسابك موقوف مؤقتاً، تواصل مع الدعم' : undefined),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    createdBy: userEmail || row.email || '',
    store_slug: row.store_slug || row.storeSlug || undefined,
    storeSlug: row.store_slug || row.storeSlug || undefined,
    medal: row.medal || undefined,
    medalNote: row.medal_note || row.medalNote || undefined,
    ratingStars: row.rating_stars || row.ratingStars || 5,
    socials: row.settings?.socials || undefined,
    defaultWholesaleDiscountPercent: row.settings?.defaultWholesaleDiscountPercent ?? 25,
    enableDailySalesReminder: row.settings?.enableDailySalesReminder ?? false,
    dailySalesReminderMode: row.settings?.dailySalesReminderMode ?? 'closing_offset',
    dailySalesReminderTime: row.settings?.dailySalesReminderTime ?? '20:00',
    workshopClosingHour: row.settings?.workshopClosingHour ?? '21:00',
    skillLevel: row.settings?.skillLevel || undefined,
    assessmentScore:
      typeof row.settings?.assessmentScore === 'number' ? row.settings.assessmentScore : undefined,
  };
}

let cachedValidSession: { session: any | null; user: any | null; ts: number } | null = null;
let inFlightValidSession: Promise<{ session: any | null; user: any | null }> | null = null;

function withFastTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/**
 * Ensures we have a valid, fresh Supabase session when online.
 * Deduplicated with a short cache & strict timeout so concurrent mounts never contend on Web Locks or hang.
 */
export async function ensureValidSupabaseSession(): Promise<{
  session: any | null;
  user: any | null;
}> {
  const now = Date.now();
  if (cachedValidSession && now - cachedValidSession.ts < 2500 && cachedValidSession.session) {
    return { session: cachedValidSession.session, user: cachedValidSession.user };
  }
  if (inFlightValidSession) return inFlightValidSession;

  const job = (async () => {
    try {
      const sessRes = await withFastTimeout(
        supabase.auth.getSession(),
        4000,
        { data: { session: null }, error: null } as any
      );
      let session = sessRes?.data?.session || null;

      const expMs = session?.expires_at ? session.expires_at * 1000 : 0;
      const isNearExpiry = Boolean(session && expMs > 0 && expMs - Date.now() < 90_000);

      if ((!session || isNearExpiry) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        try {
          const refRes = await withFastTimeout(
            supabase.auth.refreshSession(),
            4500,
            { data: { session: null }, error: null } as any
          );
          if (refRes?.data?.session) {
            session = refRes.data.session;
          }
        } catch {
          // ignore refresh errors when offline or no refresh token
        }
      }

      const out = { session, user: session?.user || null };
      if (session) {
        cachedValidSession = { ...out, ts: Date.now() };
      } else {
        cachedValidSession = null;
      }
      return out;
    } catch {
      return { session: null, user: null };
    }
  })().finally(() => {
    inFlightValidSession = null;
  });

  inFlightValidSession = job;
  return job;
}

/**
 * Quick check if there is an active session
 */
export async function hasActiveSupabaseSession(): Promise<boolean> {
  const { user } = await ensureValidSupabaseSession();
  return Boolean(user);
}

/**
 * Retrieves valid cached profile from localStorage if present
 */
export function getLocalCachedProfile(): UserProfile | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('alshams_profile');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.id &&
      parsed.id !== 'workshop_demo' &&
      parsed.workshopId !== 'workshop_demo' &&
      parsed.id !== '00000000-0000-0000-0000-000000000000'
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function selectBestMatchingWorkshop(rows: any[], user: any): any | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const metaWid = (user?.user_metadata as any)?.workshop_id;
  if (metaWid) {
    const exactMeta = rows.find((r) => r.id === metaWid || r.workshop_id === metaWid);
    if (exactMeta) return exactMeta;
  }
  return rows[0];
}

function getValidatedCachedProfileForUser(user: any): UserProfile | null {
  const cached = getLocalCachedProfile();
  if (!cached) return null;
  if (!user) return cached;
  const sameOwner =
    cached.ownerUid === user.id ||
    (user.email && cached.email && cached.email.toLowerCase() === user.email.toLowerCase());
  return sameOwner ? cached : null;
}

let inFlightWorkshopLookup: Promise<{
  workshop: UserProfile | null;
  rawRow: RawSupabaseWorkshop | null;
  error: SupabaseErrorResult | null;
  isOfflineFallback?: boolean;
}> | null = null;

/**
 * Fetches current user's owned workshop row directly from Supabase (strictly filtered by owner_id / owner_uid / user metadata).
 * Deduplicated and bounded by strict timeouts so login/boot never stalls.
 */
export async function getCurrentWorkshopFromSupabase(knownUser?: any): Promise<{
  workshop: UserProfile | null;
  rawRow: RawSupabaseWorkshop | null;
  error: SupabaseErrorResult | null;
  isOfflineFallback?: boolean;
}> {
  if (inFlightWorkshopLookup) return inFlightWorkshopLookup;

  const job = (async () => {
    try {
      const user = knownUser || (await ensureValidSupabaseSession()).user;

      if (!user) {
        const cached = getLocalCachedProfile();
        if (cached) {
          return { workshop: cached, rawRow: null, error: null, isOfflineFallback: true };
        }
        return { workshop: null, rawRow: null, error: null };
      }

      const runOwnerQuery = async () => {
        // 1. Primary strict lookup by owner_id or owner_uid (bounded to 3 rows + 6s timeout)
        const primary = await withFastTimeout(
          Promise.resolve(
            supabase
              .from('workshops')
              .select('*')
              .or(`owner_id.eq.${user.id},owner_uid.eq.${user.id}`)
              .order('created_at', { ascending: true })
              .limit(3)
          ),
          6000,
          { data: null, error: { message: 'timeout', code: 'TIMEOUT' } } as any
        );

        if (primary.error) return { row: null, error: primary.error };
        const best = selectBestMatchingWorkshop(primary.data || [], user);
        if (best) return { row: best, error: null };

        // 2. Secondary lookup by email if legacy row lacked owner_id
        if (user.email) {
          const byEmail = await withFastTimeout(
            Promise.resolve(
              supabase
                .from('workshops')
                .select('*')
                .ilike('email', user.email)
                .order('created_at', { ascending: true })
                .limit(2)
            ),
            4500,
            { data: null, error: null } as any
          );
          if (!byEmail.error && byEmail.data && byEmail.data.length > 0) {
            return { row: selectBestMatchingWorkshop(byEmail.data, user), error: null };
          }
        }

        // 3. Tertiary lookup by metadata workshop_id ONLY when unowned or matching
        const metaWid = (user.user_metadata as any)?.workshop_id;
        if (metaWid && isValidUuid(metaWid)) {
          const byMeta = await withFastTimeout(
            Promise.resolve(
              supabase
                .from('workshops')
                .select('*')
                .eq('id', metaWid)
                .maybeSingle()
            ),
            4000,
            { data: null, error: null } as any
          );
          if (!byMeta.error && byMeta.data) {
            if (!byMeta.data.owner_id || byMeta.data.owner_id === user.id) {
              return { row: byMeta.data, error: null };
            }
          }
        }

        return { row: null, error: null };
      };

      let { row: data, error } = await runOwnerQuery();

      // Retry once on 42501 settling delay
      if (error && (error.code === '42501' || error.message?.includes('permission denied'))) {
        await new Promise((res) => setTimeout(res, 250));
        const retry = await runOwnerQuery();
        data = retry.row;
        error = retry.error;
      }

      if (error) {
        console.warn('[SupabaseService] Error querying workshops:', error);
        const cached = getValidatedCachedProfileForUser(user);
        if (cached) {
          return { workshop: cached, rawRow: null, error: null, isOfflineFallback: true };
        }
        return { workshop: null, rawRow: null, error: getArabicSupabaseError(error) };
      }

      if (!data) {
        const cached = getValidatedCachedProfileForUser(user);
        if (cached) {
          return { workshop: cached, rawRow: null, error: null, isOfflineFallback: true };
        }
        return { workshop: null, rawRow: null, error: null };
      }

      let enrichedRow = { ...data };
      const meta = (user.user_metadata || {}) as Record<string, any>;
      const placeholderArtists = new Set(['', 'فنان', 'فنان الشمساوية', 'صاحب الورشة']);
      const placeholderBrands = new Set(['', 'ورشة الشمس', 'ورشة الشمساوية', 'الشمساوية هاند ميد']);

      const curArtist = String(enrichedRow.artist_name || '').trim();
      const curBrand = String(enrichedRow.brand_name || '').trim();

      if (placeholderArtists.has(curArtist) || placeholderBrands.has(curBrand) || !enrichedRow.phone) {
        try {
          const profRes = await withFastTimeout(
            Promise.resolve(
              supabase
                .from('profiles')
                .select('artist_name, full_name, name, brand_name, phone_number, phone')
                .eq('id', user.id)
                .maybeSingle()
            ),
            3000,
            { data: null } as any
          );
          const prof = profRes?.data;

          const profArtist = String(prof?.artist_name || prof?.full_name || prof?.name || meta.artist_name || meta.full_name || meta.name || '').trim();
          const profBrand = String(prof?.brand_name || meta.brand_name || '').trim();
          const profPhone = String(prof?.phone_number || prof?.phone || meta.phone_number || meta.phone || '').trim();

          if (placeholderArtists.has(curArtist) && profArtist && !placeholderArtists.has(profArtist)) {
            enrichedRow.artist_name = profArtist;
          }
          if (placeholderBrands.has(curBrand) && profBrand && !placeholderBrands.has(profBrand)) {
            enrichedRow.brand_name = profBrand;
          }
          if (!enrichedRow.phone && profPhone) {
            enrichedRow.phone = profPhone;
          }
        } catch {
          // profiles fallback optional
        }
      }

      const userProfile = mapWorkshopRowToUserProfile(enrichedRow, enrichedRow.email || user.email);
      return { workshop: userProfile, rawRow: enrichedRow, error: null };
    } catch (err: any) {
      console.warn('[SupabaseService] Exception in getCurrentWorkshopFromSupabase:', err);
      const cached = getLocalCachedProfile();
      if (cached) {
        return { workshop: cached, rawRow: null, error: null, isOfflineFallback: true };
      }
      return { workshop: null, rawRow: null, error: getArabicSupabaseError(err) };
    }
  })().finally(() => {
    inFlightWorkshopLookup = null;
  });

  inFlightWorkshopLookup = job;
  return job;
}

const REAL_WORKSHOP_ID_CACHE_KEY = 'alshams_real_workshop_id_by_uid_v1';
const realWorkshopIdMemCache = new Map<string, { id: string; ts: number }>();
const realWorkshopIdInFlight = new Map<string, Promise<string | null>>();

function readRealWorkshopCache(): Record<string, string> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = localStorage.getItem(REAL_WORKSHOP_ID_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeRealWorkshopCache(uid: string, workshopId: string): void {
  if (!uid || !workshopId || uid === workshopId || !isValidUuid(workshopId)) return;
  realWorkshopIdMemCache.set(uid, { id: workshopId, ts: Date.now() });
  try {
    if (typeof window === 'undefined') return;
    const map = readRealWorkshopCache();
    if (map[uid] !== workshopId) {
      map[uid] = workshopId;
      localStorage.setItem(REAL_WORKSHOP_ID_CACHE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Resolves the canonical `workshops.id` for Supabase writes (products / marketplace_products).
 * Guarantees `workshop_id` is ALWAYS the real `workshops.id` and NEVER `profile.id` / `auth.uid()`
 * whenever a workshop row exists for the authenticated user.
 */
export async function resolveRealWorkshopId(
  candidateWorkshopId?: string | null,
  profile?: Partial<UserProfile> | null
): Promise<string> {
  const cleanCandidate = String(candidateWorkshopId || '').trim();
  const profileWorkshopId = String(profile?.workshopId || '').trim();
  const profileTenantId = String(profile?.tenantId || '').trim();
  const profileOwnerUid = String(profile?.ownerUid || '').trim();

  let authUser: any = null;
  try {
    const { data } = await supabase.auth.getSession();
    authUser = data?.session?.user || null;
  } catch {
    // ignore
  }

  const authUid = String(authUser?.id || profileOwnerUid || '').trim();

  // Super Admins editing/impersonating another workshop keep the explicit target workshop UUID
  const isAdminRole = profile?.role === 'superadmin' || profile?.role === 'admin';
  if (
    isAdminRole &&
    cleanCandidate &&
    isValidUuid(cleanCandidate) &&
    cleanCandidate !== authUid &&
    cleanCandidate !== '00000000-0000-0000-0000-000000000000'
  ) {
    return cleanCandidate;
  }

  if (authUid && isValidUuid(authUid)) {
    const mem = realWorkshopIdMemCache.get(authUid);
    if (mem && Date.now() - mem.ts < 5 * 60_000 && isValidUuid(mem.id)) {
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
            const best = selectBestMatchingWorkshop(wsPrimary?.data || [], authUser);
            if (best?.id && isValidUuid(best.id)) {
              writeRealWorkshopCache(authUid, best.id);
              return best.id;
            }

            const email = String(authUser.email || profile?.email || '').trim();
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
              const byEmailBest = selectBestMatchingWorkshop(wsByEmail?.data || [], authUser);
              if (byEmailBest?.id && isValidUuid(byEmailBest.id)) {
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
            if (profWid && isValidUuid(profWid) && profWid !== authUid) {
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
      if (resolved && isValidUuid(resolved)) {
        return resolved;
      }
    }

    const stored = readRealWorkshopCache()[authUid];
    if (stored && isValidUuid(stored) && stored !== authUid) {
      return stored;
    }
  }

  const nonAuthPreferred = [profileWorkshopId, profileTenantId, cleanCandidate].find(
    (v) => v && isValidUuid(v) && v !== authUid && v !== '00000000-0000-0000-0000-000000000000'
  );
  if (nonAuthPreferred) return nonAuthPreferred;

  return profileWorkshopId || profileTenantId || cleanCandidate || String(profile?.id || '').trim();
}

/**
 * Calls supabase.rpc('create_my_workshop', { p_brand, p_artist, p_gender, p_country, p_currency, p_phone }) directly
 */
export async function createMyWorkshopRpc(params: {
  brand: string;
  artist: string;
  gender: 'male' | 'female';
  country: string;
  currency: string;
  phone: string;
}): Promise<{ workshop: UserProfile | null; error: SupabaseErrorResult | null }> {
  try {
    const rpcParams = {
      p_brand: params.brand.trim(),
      p_artist: params.artist.trim(),
      p_gender: params.gender === 'male' ? 'male' : 'female',
      p_country: params.country.trim(),
      p_currency: params.currency.trim(),
      p_phone: params.phone.trim(),
    };

    console.log('[SupabaseService] Calling create_my_workshop RPC...');
    const { error } = await supabase.rpc('create_my_workshop', rpcParams);

    if (error) {
      console.error('[SupabaseService] create_my_workshop RPC error:', error);
      return { workshop: null, error: getArabicSupabaseError(error) };
    }

    // Now re-fetch current workshop row to get complete data
    const current = await getCurrentWorkshopFromSupabase();
    if (current.error) {
      return { workshop: null, error: current.error };
    }

    return { workshop: current.workshop, error: null };
  } catch (err: any) {
    return { workshop: null, error: getArabicSupabaseError(err) };
  }
}

/**
 * Updates workshop in Supabase table `workshops` directly.
 */
export async function updateWorkshopProfileInSupabase(
  workshopId: string,
  fields: {
    brandName?: string;
    artistName?: string;
    gender?: 'male' | 'female';
    familyName?: string;
    country?: string;
    currency?: string;
    phone?: string;
    selectedCrafts?: string[];
    settings?: any;
    logoData?: string;
    welcomeShown?: boolean;
    storeSlug?: string;
    store_slug?: string;
  }
): Promise<{ updated: UserProfile | null; error: SupabaseErrorResult | null }> {
  try {
    const { user } = await ensureValidSupabaseSession();
    const payload: Record<string, any> = {};

    if (fields.brandName !== undefined) payload.brand_name = fields.brandName.trim();
    if (fields.artistName !== undefined) payload.artist_name = fields.artistName.trim();
    if (fields.gender !== undefined) payload.gender = fields.gender;
    if (fields.familyName !== undefined) payload.family_name = fields.familyName.trim();
    if (fields.country !== undefined) payload.country = fields.country.trim();
    if (fields.currency !== undefined) payload.currency = fields.currency.trim();
    if (fields.phone !== undefined) payload.phone = fields.phone.trim();
    if (fields.selectedCrafts !== undefined) payload.selected_crafts = fields.selectedCrafts;
    if (fields.settings !== undefined) payload.settings = fields.settings;
    if (fields.logoData !== undefined) payload.logo_data = fields.logoData;
    if (fields.welcomeShown !== undefined) payload.welcome_shown = fields.welcomeShown;
    const finalSlug = fields.store_slug || fields.storeSlug;
    if (finalSlug !== undefined) payload.store_slug = finalSlug.trim().toLowerCase().replace(/\s+/g, '-');

    let data: any = null;
    let error: any = null;

    if (workshopId && isValidUuid(workshopId)) {
      const res = await supabase
        .from('workshops')
        .update(payload)
        .eq('id', workshopId)
        .select()
        .maybeSingle();
      data = res.data;
      error = res.error;
    }

    // Recovery 1: If no row matched `id = workshopId`, look up the user's owned workshop row by owner_id / email
    if (!data && !error && user) {
      const ownedRes = await supabase
        .from('workshops')
        .select('id')
        .or(`owner_id.eq.${user.id},owner_uid.eq.${user.id}`)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      const ownedId = ownedRes.data?.id;
      if (ownedId) {
        const res2 = await supabase
          .from('workshops')
          .update(payload)
          .eq('id', ownedId)
          .select()
          .maybeSingle();
        data = res2.data;
        error = res2.error;
      } else {
        // Recovery 2: No row exists in `workshops` (e.g. deleted during cleanup or incomplete registration) -> create it cleanly!
        const meta = (user.user_metadata || {}) as Record<string, any>;
        const safeBrand = payload.brand_name || meta.brand_name || 'ورشة حرفية';
        const safeArtist = payload.artist_name || meta.artist_name || meta.full_name || user.email?.split('@')[0] || 'فنان';
        const safeGender: 'male' | 'female' = payload.gender === 'male' ? 'male' : 'female';
        const safeCountry = payload.country || 'جمهورية مصر العربية';
        const safeCurrency = payload.currency || 'EGP';
        const safePhone = payload.phone || meta.phone || '';

        try {
          const { error: rpcErr } = await supabase.rpc('create_my_workshop', {
            p_brand: safeBrand,
            p_artist: safeArtist,
            p_gender: safeGender,
            p_country: safeCountry,
            p_currency: safeCurrency,
            p_phone: safePhone,
          });
          if (!rpcErr) {
            const createdLookup = await supabase
              .from('workshops')
              .select('id')
              .or(`owner_id.eq.${user.id},owner_uid.eq.${user.id}`)
              .order('created_at', { ascending: true })
              .limit(1)
              .maybeSingle();

            if (createdLookup.data?.id) {
              const res3 = await supabase
                .from('workshops')
                .update({ ...payload, email: user.email || undefined })
                .eq('id', createdLookup.data.id)
                .select()
                .maybeSingle();
              data = res3.data;
              error = res3.error;
            }
          }
        } catch {
          // Fallback to direct insert below
        }

        if (!data && !error) {
          const insRes = await supabase
            .from('workshops')
            .insert({
              owner_id: user.id,
              email: user.email || '',
              brand_name: safeBrand,
              artist_name: safeArtist,
              gender: safeGender,
              country: safeCountry,
              currency: safeCurrency,
              phone: safePhone,
              ...payload,
            })
            .select()
            .maybeSingle();
          data = insRes.data;
          error = insRes.error;
        }
      }
    }

    if (error) {
      return { updated: null, error: getArabicSupabaseError(error) };
    }

    if (!data) {
      return {
        updated: null,
        error: {
          code: 'WORKSHOP_NOT_FOUND',
          message: 'No workshop row found or updated for this account',
          arabicMessage: 'لم يتم العثور على سجل الورشة في قاعدة البيانات أو تعذر تحديثه. يرجى تسجيل الخروج وإعادة الدخول.',
        },
      };
    }

    // Best-effort sync to `profiles` and `auth.user_metadata` so all views stay consistent
    if (user) {
      const syncTasks: Promise<any>[] = [
        Promise.resolve(
          supabase.from('profiles').upsert(
            {
              id: user.id,
              workshop_id: data.id,
              email: user.email || data.email || '',
              artist_name: data.artist_name,
              brand_name: data.brand_name,
              full_name: data.artist_name,
              name: data.artist_name,
              phone: data.phone || '',
              country: data.country || 'جمهورية مصر العربية',
              currency: data.currency || 'EGP',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
        ),
        supabase.auth.updateUser({
          data: {
            artist_name: data.artist_name,
            brand_name: data.brand_name,
            gender: data.gender,
            phone: data.phone || '',
            phone_number: data.phone || '',
            workshop_id: data.id,
          },
        }),
      ];
      await Promise.allSettled(syncTasks);
    }

    const updatedProfile = mapWorkshopRowToUserProfile(data, data?.email || user?.email);
    return { updated: updatedProfile, error: null };
  } catch (err: any) {
    return { updated: null, error: getArabicSupabaseError(err) };
  }
}

// -------------------------------------------------------------
// Units (وحدات القياس) Domain Operations (Hybrid Cloud + Local Cache)
// Table: units(id, workshop_id, name, small_unit, factor>0)
// -------------------------------------------------------------

export interface SupabaseUnit {
  id: string;
  workshop_id: string;
  name: string;
  small_unit: string;
  factor: number;
}

const UNITS_CACHE_PREFIX = 'alshams_units_cache_';
const SUPPLIERS_CACHE_PREFIX = 'alshams_suppliers_cache_';
const MATERIALS_CACHE_PREFIX = 'alshams_materials_cache_';

const DEFAULT_UNIT_TEMPLATES = [
  { name: 'كيلو', small_unit: 'جرام', factor: 1000 },
  { name: 'متر', small_unit: 'سم', factor: 100 },
  { name: 'قطعة', small_unit: 'قطعة', factor: 1 },
  { name: 'لفة', small_unit: 'متر', factor: 100 },
  { name: 'دستة', small_unit: 'قطعة', factor: 12 },
  { name: 'لتر', small_unit: 'مل', factor: 1000 },
];

function buildOrGetCachedDefaultUnits(workshopId: string): SupabaseUnit[] {
  const existing = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
  if (existing.length > 0) return existing;
  const created: SupabaseUnit[] = DEFAULT_UNIT_TEMPLATES.map((tpl) => ({
    id: generateUuid(),
    workshop_id: workshopId,
    name: tpl.name,
    small_unit: tpl.small_unit,
    factor: tpl.factor,
  }));
  writeLocalCache(UNITS_CACHE_PREFIX + workshopId, created);
  return created;
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export async function getUnitsFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseUnit[]; error: SupabaseErrorResult | null; isOfflineFallback?: boolean }> {
  const cachedUnits = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
  const pendingUnitPayloads: SupabaseUnit[] = getOfflineMutations(workshopId)
    .filter((m) => m.type === 'unit_upsert' && m.payload?.id)
    .map((m) => m.payload as SupabaseUnit);

  try {
    if (!workshopId || workshopId === 'workshop_demo' || workshopId === '00000000-0000-0000-0000-000000000000') {
      const localList = cachedUnits.length > 0 ? cachedUnits : buildOrGetCachedDefaultUnits(workshopId || 'workshop_demo');
      return { data: localList, error: null, isOfflineFallback: true };
    }

    const { user } = await ensureValidSupabaseSession();
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const mergedOffline = mergeById(pendingUnitPayloads, cachedUnits);
      return {
        data: mergedOffline.length > 0 ? mergedOffline : buildOrGetCachedDefaultUnits(workshopId),
        error: null,
        isOfflineFallback: true,
      };
    }

    const { data, error } = await supabase
      .from('units')
      .select('id, workshop_id, name, small_unit, factor')
      .eq('workshop_id', workshopId)
      .order('name', { ascending: true });

    if (error) {
      const mergedOffline = mergeById(pendingUnitPayloads, cachedUnits);
      if (error.code === '42501' || error.message?.includes('permission denied') || isNetworkOrOfflineError(error)) {
        console.warn('[SupabaseService] units query fallback to local cache:', error.code || error.message);
        return {
          data: mergedOffline.length > 0 ? mergedOffline : buildOrGetCachedDefaultUnits(workshopId),
          error: null,
          isOfflineFallback: true,
        };
      }
      return { data: mergedOffline, error: getArabicSupabaseError(error) };
    }

    const cloudUnits = (data as SupabaseUnit[]) || [];
    const merged = mergeById(pendingUnitPayloads, cloudUnits.length > 0 ? cloudUnits : cachedUnits);
    if (cloudUnits.length > 0) {
      writeLocalCache(UNITS_CACHE_PREFIX + workshopId, mergeById(pendingUnitPayloads, cloudUnits));
    }
    return { data: merged, error: null };
  } catch (err: any) {
    const mergedOffline = mergeById(pendingUnitPayloads, cachedUnits);
    if (mergedOffline.length > 0 || isNetworkOrOfflineError(err)) {
      return {
        data: mergedOffline.length > 0 ? mergedOffline : buildOrGetCachedDefaultUnits(workshopId),
        error: null,
        isOfflineFallback: true,
      };
    }
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function createUnitInSupabase(
  workshopId: string,
  payload: { name: string; small_unit: string; factor: number; id?: string }
): Promise<{ data: SupabaseUnit | null; error: SupabaseErrorResult | null; isOfflineQueued?: boolean }> {
  const unitId = isValidUuid(payload.id) ? payload.id! : generateUuid();
  const row: SupabaseUnit = {
    id: unitId,
    workshop_id: workshopId,
    name: payload.name.trim(),
    small_unit: payload.small_unit.trim(),
    factor: Number(payload.factor) > 0 ? Number(payload.factor) : 1,
  };

  const cacheUnitLocally = (u: SupabaseUnit, queueForSync: boolean) => {
    const existing = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
    writeLocalCache(UNITS_CACHE_PREFIX + workshopId, mergeById([u], existing));
    if (queueForSync && isValidUuid(workshopId)) {
      enqueueOfflineMutation({
        workshopId,
        type: 'unit_upsert',
        payload: u,
      });
    }
  };

  try {
    const { user } = await ensureValidSupabaseSession();
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false) || !isValidUuid(workshopId)) {
      cacheUnitLocally(row, true);
      return { data: row, error: null, isOfflineQueued: true };
    }

    const { data, error } = await supabase
      .from('units')
      .insert(row)
      .select('id, workshop_id, name, small_unit, factor')
      .single();

    if (error) {
      if (isNetworkOrOfflineError(error)) {
        cacheUnitLocally(row, true);
        return { data: row, error: null, isOfflineQueued: true };
      }
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseUnit;
    cacheUnitLocally(saved, false);
    return { data: saved, error: null };
  } catch (err: any) {
    if (isNetworkOrOfflineError(err)) {
      cacheUnitLocally(row, true);
      return { data: row, error: null, isOfflineQueued: true };
    }
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function updateUnitInSupabase(
  unitId: string,
  workshopId: string,
  payload: { name?: string; small_unit?: string; factor?: number }
): Promise<{ data: SupabaseUnit | null; error: SupabaseErrorResult | null }> {
  try {
    const updates: any = {};
    if (payload.name !== undefined) updates.name = payload.name.trim();
    if (payload.small_unit !== undefined) updates.small_unit = payload.small_unit.trim();
    if (payload.factor !== undefined) updates.factor = Number(payload.factor) > 0 ? Number(payload.factor) : 1;

    await ensureValidSupabaseSession();
    const { data, error } = await supabase
      .from('units')
      .update(updates)
      .eq('id', unitId)
      .eq('workshop_id', workshopId)
      .select('id, workshop_id, name, small_unit, factor')
      .single();

    if (error) {
      if (isNetworkOrOfflineError(error)) {
        const existing = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
        const found = existing.find((u) => u.id === unitId);
        if (found) {
          const updated = { ...found, ...updates };
          writeLocalCache(UNITS_CACHE_PREFIX + workshopId, mergeById([updated], existing));
          enqueueOfflineMutation({ workshopId, type: 'unit_upsert', payload: updated });
          return { data: updated, error: null };
        }
      }
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseUnit;
    const existing = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
    writeLocalCache(UNITS_CACHE_PREFIX + workshopId, mergeById([saved], existing));
    return { data: saved, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function deleteUnitFromSupabase(
  unitId: string,
  workshopId: string
): Promise<{ success: boolean; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const { error } = await supabase
      .from('units')
      .delete()
      .eq('id', unitId)
      .eq('workshop_id', workshopId);

    if (error) {
      return { success: false, error: getArabicSupabaseError(error) };
    }

    const existing = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
    writeLocalCache(UNITS_CACHE_PREFIX + workshopId, existing.filter((u) => u.id !== unitId));
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: getArabicSupabaseError(err) };
  }
}

/**
 * إنشاء الوحدات الافتراضية للورشة إذا كانت فارغة مع ضمان توفرها محلياً في كل الأحوال
 */
export async function ensureDefaultUnitsInSupabase(
  workshopId: string
): Promise<SupabaseUnit[]> {
  try {
    const existing = await getUnitsFromSupabase(workshopId);
    if (existing.data.length > 0 && !existing.isOfflineFallback) {
      return existing.data;
    }

    const { user } = await ensureValidSupabaseSession();
    if (user && isValidUuid(workshopId) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const defaultUnits = DEFAULT_UNIT_TEMPLATES.map((tpl) => ({
        id: generateUuid(),
        workshop_id: workshopId,
        name: tpl.name,
        small_unit: tpl.small_unit,
        factor: tpl.factor,
      }));

      const { data, error } = await supabase
        .from('units')
        .insert(defaultUnits)
        .select('id, workshop_id, name, small_unit, factor');

      if (!error && data && data.length > 0) {
        const saved = data as SupabaseUnit[];
        writeLocalCache(UNITS_CACHE_PREFIX + workshopId, saved);
        return saved;
      }
    }

    return existing.data.length > 0 ? existing.data : buildOrGetCachedDefaultUnits(workshopId);
  } catch (err) {
    console.error('Error ensuring default units:', err);
    return buildOrGetCachedDefaultUnits(workshopId);
  }
}

// -------------------------------------------------------------
// Suppliers (الموردين) Domain Operations (Hybrid Cloud + Local Cache)
// Table: suppliers(id, workshop_id, name, phone, address, notes)
// -------------------------------------------------------------

export interface SupabaseSupplier {
  id: string;
  workshop_id: string;
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export async function getSuppliersFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseSupplier[]; error: SupabaseErrorResult | null; isOfflineFallback?: boolean }> {
  const cached = readLocalCache<SupabaseSupplier>(SUPPLIERS_CACHE_PREFIX + workshopId);
  const pending = getOfflineMutations(workshopId)
    .filter((m) => m.type === 'supplier_upsert' && m.payload?.id)
    .map((m) => ({
      id: m.payload.id,
      workshop_id: workshopId,
      name: m.payload.name || m.payload.company_name || 'مورد',
      phone: m.payload.phone || m.payload.phone_number || undefined,
      address: m.payload.address || undefined,
      notes: m.payload.notes || undefined,
    })) as SupabaseSupplier[];

  try {
    if (!workshopId || workshopId === 'workshop_demo' || workshopId === '00000000-0000-0000-0000-000000000000') {
      return { data: mergeById(pending, cached), error: null, isOfflineFallback: true };
    }
    const { user } = await ensureValidSupabaseSession();
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return { data: mergeById(pending, cached), error: null, isOfflineFallback: true };
    }

    const { data, error } = await supabase
      .from('suppliers')
      .select('id, workshop_id, name, phone, address, notes')
      .eq('workshop_id', workshopId)
      .order('name', { ascending: true });

    if (error) {
      const localList = mergeById(pending, cached);
      if (error.code === '42501' || error.message?.includes('permission denied') || isNetworkOrOfflineError(error)) {
        console.warn('[SupabaseService] suppliers query fallback to local cache:', error.code || error.message);
        return { data: localList, error: null, isOfflineFallback: true };
      }
      return { data: localList, error: getArabicSupabaseError(error) };
    }

    const cloudList = (data as SupabaseSupplier[]) || [];
    const merged = mergeById(pending, cloudList);
    writeLocalCache(SUPPLIERS_CACHE_PREFIX + workshopId, merged);
    return { data: merged, error: null };
  } catch (err: any) {
    const localList = mergeById(pending, cached);
    if (localList.length > 0 || isNetworkOrOfflineError(err)) {
      return { data: localList, error: null, isOfflineFallback: true };
    }
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function createSupplierInSupabase(
  workshopId: string,
  payload: { name: string; phone?: string; address?: string; notes?: string; id?: string }
): Promise<{ data: SupabaseSupplier | null; error: SupabaseErrorResult | null; isOfflineQueued?: boolean }> {
  const supId = isValidUuid(payload.id) ? payload.id! : generateUuid();
  const row: any = {
    id: supId,
    workshop_id: workshopId,
    name: payload.name.trim(),
    phone: payload.phone ? payload.phone.trim() : null,
    address: payload.address ? payload.address.trim() : null,
    notes: payload.notes ? payload.notes.trim() : null,
  };

  const cacheSupplierLocally = (s: SupabaseSupplier, queueForSync: boolean) => {
    const existing = readLocalCache<SupabaseSupplier>(SUPPLIERS_CACHE_PREFIX + workshopId);
    writeLocalCache(SUPPLIERS_CACHE_PREFIX + workshopId, mergeById([s], existing));
    if (queueForSync && isValidUuid(workshopId)) {
      enqueueOfflineMutation({
        workshopId,
        type: 'supplier_upsert',
        payload: row,
      });
    }
  };

  try {
    const { user } = await ensureValidSupabaseSession();
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false) || !isValidUuid(workshopId)) {
      cacheSupplierLocally(row as SupabaseSupplier, true);
      return { data: row as SupabaseSupplier, error: null, isOfflineQueued: true };
    }

    const { data, error } = await supabase
      .from('suppliers')
      .insert(row)
      .select('id, workshop_id, name, phone, address, notes')
      .single();

    if (error) {
      if (isNetworkOrOfflineError(error)) {
        cacheSupplierLocally(row as SupabaseSupplier, true);
        return { data: row as SupabaseSupplier, error: null, isOfflineQueued: true };
      }
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseSupplier;
    cacheSupplierLocally(saved, false);
    return { data: saved, error: null };
  } catch (err: any) {
    if (isNetworkOrOfflineError(err)) {
      cacheSupplierLocally(row as SupabaseSupplier, true);
      return { data: row as SupabaseSupplier, error: null, isOfflineQueued: true };
    }
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function updateSupplierInSupabase(
  id: string,
  workshopId: string,
  payload: { name?: string; phone?: string; address?: string; notes?: string }
): Promise<{ data: SupabaseSupplier | null; error: SupabaseErrorResult | null }> {
  try {
    const updates: any = {};
    if (payload.name !== undefined) updates.name = payload.name.trim();
    if (payload.phone !== undefined) updates.phone = payload.phone.trim() || null;
    if (payload.address !== undefined) updates.address = payload.address.trim() || null;
    if (payload.notes !== undefined) updates.notes = payload.notes.trim() || null;

    await ensureValidSupabaseSession();
    const { data, error } = await supabase
      .from('suppliers')
      .update(updates)
      .eq('id', id)
      .eq('workshop_id', workshopId)
      .select('id, workshop_id, name, phone, address, notes')
      .single();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseSupplier;
    const existing = readLocalCache<SupabaseSupplier>(SUPPLIERS_CACHE_PREFIX + workshopId);
    writeLocalCache(SUPPLIERS_CACHE_PREFIX + workshopId, mergeById([saved], existing));
    return { data: saved, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function deleteSupplierInSupabase(
  id: string,
  workshopId: string
): Promise<{ success: boolean; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const { error } = await supabase
      .from('suppliers')
      .delete()
      .eq('id', id)
      .eq('workshop_id', workshopId);

    if (error) {
      return { success: false, error: getArabicSupabaseError(error) };
    }

    const existing = readLocalCache<SupabaseSupplier>(SUPPLIERS_CACHE_PREFIX + workshopId);
    writeLocalCache(SUPPLIERS_CACHE_PREFIX + workshopId, existing.filter((s) => s.id !== id));
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: getArabicSupabaseError(err) };
  }
}

// -------------------------------------------------------------
// Customers (العملاء) Domain Operations
// Table: customers(id, workshop_id, name, phone, address, notes)
// -------------------------------------------------------------

export interface SupabaseCustomer {
  id: string;
  workshop_id: string;
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export async function getCustomersFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseCustomer[]; error: SupabaseErrorResult | null; isOfflineFallback?: boolean }> {
  try {
    if (!workshopId || workshopId === 'workshop_demo' || workshopId === '00000000-0000-0000-0000-000000000000') {
      return { data: [], error: null, isOfflineFallback: true };
    }
    const { user } = await ensureValidSupabaseSession();
    if (!user) {
      return { data: [], error: null, isOfflineFallback: true };
    }
    const { data, error } = await supabase
      .from('customers')
      .select('id, workshop_id, name, phone, address, notes')
      .eq('workshop_id', workshopId)
      .order('name', { ascending: true });

    if (error) {
      if (error.code === '42501' || error.message?.includes('permission denied')) {
        console.warn('[SupabaseService] customers query 42501 notice; offline-first active.');
        return { data: [], error: null, isOfflineFallback: true };
      }
      return { data: [], error: getArabicSupabaseError(error) };
    }

    return { data: (data as SupabaseCustomer[]) || [], error: null };
  } catch (err: any) {
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function createCustomerInSupabase(
  workshopId: string,
  payload: { name: string; phone?: string; address?: string; notes?: string; id?: string }
): Promise<{ data: SupabaseCustomer | null; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const row: any = {
      id: isValidUuid(payload.id) ? payload.id : generateUuid(),
      workshop_id: workshopId,
      name: payload.name.trim(),
      phone: payload.phone ? payload.phone.trim() : null,
      address: payload.address ? payload.address.trim() : null,
      notes: payload.notes ? payload.notes.trim() : null,
    };

    const { data, error } = await supabase
      .from('customers')
      .insert(row)
      .select('id, workshop_id, name, phone, address, notes')
      .single();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    return { data: data as SupabaseCustomer, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function updateCustomerInSupabase(
  id: string,
  workshopId: string,
  payload: { name?: string; phone?: string; address?: string; notes?: string }
): Promise<{ data: SupabaseCustomer | null; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const updates: any = {};
    if (payload.name !== undefined) updates.name = payload.name.trim();
    if (payload.phone !== undefined) updates.phone = payload.phone.trim() || null;
    if (payload.address !== undefined) updates.address = payload.address.trim() || null;
    if (payload.notes !== undefined) updates.notes = payload.notes.trim() || null;

    const { data, error } = await supabase
      .from('customers')
      .update(updates)
      .eq('id', id)
      .eq('workshop_id', workshopId)
      .select('id, workshop_id, name, phone, address, notes')
      .single();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    return { data: data as SupabaseCustomer, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function deleteCustomerInSupabase(
  id: string,
  workshopId: string
): Promise<{ success: boolean; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const { error } = await supabase
      .from('customers')
      .delete()
      .eq('id', id)
      .eq('workshop_id', workshopId);

    if (error) {
      return { success: false, error: getArabicSupabaseError(error) };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: getArabicSupabaseError(err) };
  }
}

// -------------------------------------------------------------
// Materials (الخامات) Domain Operations (Hybrid Cloud + Local Cache)
// Table: materials(id, workshop_id, name, kind:'primary'|'extra', supplier_id, unit_id, purchase_price>=0, market_name, market_unit_factor>0)
// -------------------------------------------------------------

export interface SupabaseMaterial {
  id: string;
  workshop_id: string;
  name: string;
  kind: 'primary' | 'extra';
  supplier_id: string | null;
  unit_id: string;
  purchase_price: number;
  market_name: string | null;
  market_unit_factor: number;
}

export async function getMaterialsFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseMaterial[]; error: SupabaseErrorResult | null; isOfflineFallback?: boolean }> {
  const cached = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
  const pending = getOfflineMutations(workshopId)
    .filter((m) => m.type === 'material_upsert' && m.payload?.id && m.payload?.unit_id)
    .map((m) => m.payload as SupabaseMaterial);

  try {
    if (!workshopId || workshopId === 'workshop_demo' || workshopId === '00000000-0000-0000-0000-000000000000') {
      return { data: mergeById(pending, cached), error: null, isOfflineFallback: true };
    }

    await ensureValidSupabaseSession();

    // نلتزم بقراءة الأعمدة المحددة فقط دون أي أعمدة صور Base64
    const { data, error } = await supabase
      .from('materials')
      .select('id, workshop_id, name, kind, supplier_id, unit_id, purchase_price, market_name, market_unit_factor')
      .eq('workshop_id', workshopId)
      .order('name', { ascending: true });

    if (error) {
      const localList = mergeById(pending, cached);
      if (isNetworkOrOfflineError(error) || localList.length > 0) {
        return { data: localList, error: null, isOfflineFallback: true };
      }
      return { data: [], error: getArabicSupabaseError(error) };
    }

    const cloudList = (data as SupabaseMaterial[]) || [];
    const merged = mergeById(pending, cloudList);
    writeLocalCache(MATERIALS_CACHE_PREFIX + workshopId, merged);
    return { data: merged, error: null };
  } catch (err: any) {
    const localList = mergeById(pending, cached);
    if (localList.length > 0 || isNetworkOrOfflineError(err)) {
      return { data: localList, error: null, isOfflineFallback: true };
    }
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function createMaterialInSupabase(
  workshopId: string,
  payload: {
    name: string;
    kind: 'primary' | 'extra';
    supplier_id?: string | null;
    unit_id: string;
    purchase_price: number;
    market_name?: string | null;
    market_unit_factor?: number;
    id?: string;
  }
): Promise<{ data: SupabaseMaterial | null; error: SupabaseErrorResult | null; isOfflineQueued?: boolean }> {
  // Ensure unit_id is always a valid UUID from cached/default units if needed
  let resolvedUnitId = payload.unit_id;
  if (!isValidUuid(resolvedUnitId)) {
    const fallbackUnits = await ensureDefaultUnitsInSupabase(workshopId);
    if (fallbackUnits[0]?.id && isValidUuid(fallbackUnits[0].id)) {
      resolvedUnitId = fallbackUnits[0].id;
    }
  }

  const matId = isValidUuid(payload.id) ? payload.id! : generateUuid();
  const row: SupabaseMaterial = {
    id: matId,
    workshop_id: workshopId,
    name: payload.name.trim(),
    kind: payload.kind === 'extra' ? 'extra' : 'primary',
    supplier_id: payload.supplier_id && isValidUuid(payload.supplier_id) ? payload.supplier_id : null,
    unit_id: resolvedUnitId,
    purchase_price: Number(payload.purchase_price) >= 0 ? Number(payload.purchase_price) : 0,
    market_name: payload.market_name ? payload.market_name.trim() : null,
    market_unit_factor: Number(payload.market_unit_factor) > 0 ? Number(payload.market_unit_factor) : 1,
  };

  const cacheMaterialLocally = (m: SupabaseMaterial, queueForSync: boolean) => {
    const existing = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
    writeLocalCache(MATERIALS_CACHE_PREFIX + workshopId, mergeById([m], existing));
    if (queueForSync && isValidUuid(workshopId)) {
      const unitsCache = readLocalCache<SupabaseUnit>(UNITS_CACHE_PREFIX + workshopId);
      const usedUnit = unitsCache.find((u) => u.id === m.unit_id);
      if (usedUnit) {
        enqueueOfflineMutation({
          workshopId,
          type: 'unit_upsert',
          payload: usedUnit,
        });
      }
      enqueueOfflineMutation({
        workshopId,
        type: 'material_upsert',
        payload: m,
      });
    }
  };

  try {
    const { user } = await ensureValidSupabaseSession();
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false) || !isValidUuid(workshopId)) {
      cacheMaterialLocally(row, true);
      return { data: row, error: null, isOfflineQueued: true };
    }

    const { data, error } = await supabase
      .from('materials')
      .insert(row)
      .select('id, workshop_id, name, kind, supplier_id, unit_id, purchase_price, market_name, market_unit_factor')
      .single();

    if (error) {
      if (isNetworkOrOfflineError(error)) {
        cacheMaterialLocally(row, true);
        return { data: row, error: null, isOfflineQueued: true };
      }
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseMaterial;
    cacheMaterialLocally(saved, false);
    return { data: saved, error: null };
  } catch (err: any) {
    if (isNetworkOrOfflineError(err)) {
      cacheMaterialLocally(row, true);
      return { data: row, error: null, isOfflineQueued: true };
    }
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function updateMaterialInSupabase(
  materialId: string,
  workshopId: string,
  payload: {
    name?: string;
    kind?: 'primary' | 'extra';
    supplier_id?: string | null;
    unit_id?: string;
    purchase_price?: number;
    market_name?: string | null;
    market_unit_factor?: number;
    current_stock?: number;
    min_limit?: number;
  }
): Promise<{ data: SupabaseMaterial | null; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const coreUpdates: any = {};
    if (payload.name !== undefined) coreUpdates.name = String(payload.name || '').trim();
    if (payload.kind !== undefined) coreUpdates.kind = payload.kind === 'extra' ? 'extra' : 'primary';
    if (payload.supplier_id !== undefined) {
      coreUpdates.supplier_id = payload.supplier_id && isValidUuid(payload.supplier_id) ? payload.supplier_id : null;
    }
    if (payload.unit_id !== undefined && isValidUuid(payload.unit_id)) coreUpdates.unit_id = payload.unit_id;
    if (payload.purchase_price !== undefined) {
      coreUpdates.purchase_price = Number(payload.purchase_price) >= 0 ? Number(payload.purchase_price) : 0;
    }
    if (payload.market_name !== undefined) {
      coreUpdates.market_name = payload.market_name ? String(payload.market_name).trim() : null;
    }
    if (payload.market_unit_factor !== undefined) {
      coreUpdates.market_unit_factor = Number(payload.market_unit_factor) > 0 ? Number(payload.market_unit_factor) : 1;
    }

    const extendedUpdates: any = { ...coreUpdates };
    if (payload.current_stock !== undefined && Number.isFinite(Number(payload.current_stock))) {
      extendedUpdates.current_stock = Math.max(0, Number(payload.current_stock));
    }
    if (payload.min_limit !== undefined && Number.isFinite(Number(payload.min_limit))) {
      extendedUpdates.min_limit = Math.max(0, Number(payload.min_limit));
    }

    if (Object.keys(extendedUpdates).length === 0) {
      const cached = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
      const found = cached.find((m) => m.id === materialId) || null;
      return { data: found, error: null };
    }

    let { data, error } = await supabase
      .from('materials')
      .update(extendedUpdates)
      .eq('id', materialId)
      .eq('workshop_id', workshopId)
      .select('id, workshop_id, name, kind, supplier_id, unit_id, purchase_price, market_name, market_unit_factor')
      .single();

    // Fallback cleanly if current_stock / min_limit columns are not yet present in DB
    if (error && (String(error.message || '').includes('current_stock') || String(error.message || '').includes('min_limit') || error.code === '42703')) {
      if (Object.keys(coreUpdates).length === 0) {
        const cached = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
        return { data: cached.find((m) => m.id === materialId) || null, error: null };
      }
      const retry = await supabase
        .from('materials')
        .update(coreUpdates)
        .eq('id', materialId)
        .eq('workshop_id', workshopId)
        .select('id, workshop_id, name, kind, supplier_id, unit_id, purchase_price, market_name, market_unit_factor')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }

    const saved = data as SupabaseMaterial;
    const existing = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
    writeLocalCache(MATERIALS_CACHE_PREFIX + workshopId, mergeById([saved], existing));
    return { data: saved, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function deleteMaterialFromSupabase(
  materialId: string,
  workshopId: string
): Promise<{ success: boolean; error: SupabaseErrorResult | null }> {
  try {
    await ensureValidSupabaseSession();
    const { error } = await supabase
      .from('materials')
      .delete()
      .eq('id', materialId)
      .eq('workshop_id', workshopId);

    if (error) {
      return { success: false, error: getArabicSupabaseError(error) };
    }

    const existing = readLocalCache<SupabaseMaterial>(MATERIALS_CACHE_PREFIX + workshopId);
    writeLocalCache(MATERIALS_CACHE_PREFIX + workshopId, existing.filter((m) => m.id !== materialId));
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: getArabicSupabaseError(err) };
  }
}

export const DEFAULT_WORKSHOP_MATERIALS: Array<{
  name: string;
  kind: 'primary';
  purchase_price: number;
  market_name: string;
  market_unit_factor: number;
}> = [
  { name: 'قطن مجدول', kind: 'primary', purchase_price: 180, market_name: 'شلة', market_unit_factor: 200 },
  { name: 'قطن محلول', kind: 'primary', purchase_price: 160, market_name: 'شلة', market_unit_factor: 200 },
  { name: 'مصري بوليستر', kind: 'primary', purchase_price: 140, market_name: 'بكرة', market_unit_factor: 250 },
  { name: 'خيش', kind: 'primary', purchase_price: 140, market_name: 'شلة', market_unit_factor: 200 },
  { name: 'كردون فاضي', kind: 'primary', purchase_price: 175, market_name: 'لفة', market_unit_factor: 500 },
  { name: 'كردون مبطن', kind: 'primary', purchase_price: 190, market_name: 'لفة', market_unit_factor: 500 },
  { name: 'كردون أمريكي', kind: 'primary', purchase_price: 200, market_name: 'لفة', market_unit_factor: 500 },
  { name: 'كليم', kind: 'primary', purchase_price: 130, market_name: 'بكرة', market_unit_factor: 500 },
];

export async function ensureDefaultMaterialsInSupabase(
  workshopId: string
): Promise<SupabaseMaterial[]> {
  try {
    const [existingRes, units] = await Promise.all([
      getMaterialsFromSupabase(workshopId),
      ensureDefaultUnitsInSupabase(workshopId),
    ]);

    let currentMaterials = existingRes.data || [];
    const kgUnit = units.find((u) => u.name === 'كيلو') || units[0];
    if (!kgUnit) return currentMaterials;

    const existingNames = new Set(
      currentMaterials.map((m) => m.name.trim().toLowerCase().replace(/\s+/g, ''))
    );

    const missing = DEFAULT_WORKSHOP_MATERIALS.filter((def) => {
      const cleanDef = def.name.trim().toLowerCase().replace(/\s+/g, '');
      return !existingNames.has(cleanDef);
    });

    if (missing.length > 0) {
      for (const item of missing) {
        const res = await createMaterialInSupabase(workshopId, {
          name: item.name,
          kind: item.kind,
          unit_id: kgUnit.id,
          purchase_price: item.purchase_price,
          market_name: item.market_name,
          market_unit_factor: item.market_unit_factor,
        });
        if (res.data) {
          currentMaterials.push(res.data);
        }
      }
    }

    return currentMaterials;
  } catch (err) {
    console.warn('ensureDefaultMaterialsInSupabase error:', err);
    const existing = await getMaterialsFromSupabase(workshopId);
    return existing.data || [];
  }
}

// -------------------------------------------------------------
// Treasuries (الخزن والعهد) Domain Operations
// -------------------------------------------------------------

export type TreasuryKind = 'main' | 'sub' | 'custody';
export type TreasuryStatus = 'open' | 'settled';
export type PaymentChannel = 'cash' | 'wallet' | 'instapay';

export interface SupabaseTreasury {
  id: string;
  workshop_id: string;
  name: string;
  kind: TreasuryKind;
  parent_id?: string | null;
  holder_name?: string | null;
  status: TreasuryStatus;
  settled_at?: string | null;
  notes?: string | null;
  min_balance?: number;
}

export interface SupabaseTreasuryBalance {
  id: string;
  workshop_id: string;
  name: string;
  kind: TreasuryKind;
  parent_id?: string | null;
  holder_name?: string | null;
  status: TreasuryStatus;
  is_main: boolean;
  cash: number;
  wallet: number;
  instapay: number;
  bank?: number;
  balance: number;
  min_balance?: number;
}

export interface SupabaseTreasuryChannelBalance {
  workshop_id: string;
  treasury_id: string;
  channel: PaymentChannel | string;
  balance: number;
}

export interface SupabaseTreasuryTransaction {
  id: string;
  treasury_id: string;
  channel: PaymentChannel | string;
  kind: 'in' | 'out' | 'transfer_in' | 'transfer_out';
  amount: number;
  category?: string | null;
  category_name?: string | null;
  ref_type?: string | null;
  ref_id?: string | null;
  note?: string | null;
  occurred_at: string;
}

export interface SupabaseTreasuryCategory {
  id: string;
  workshop_id: string;
  category_name: string;
  type: 'in' | 'out';
  notes?: string | null;
  created_at?: string;
}

const treasuryBalancesCache = new Map<
  string,
  { expiresAt: number; result: { data: SupabaseTreasuryBalance[]; error: SupabaseErrorResult | null } }
>();
const treasuryBalancesInFlight = new Map<
  string,
  Promise<{ data: SupabaseTreasuryBalance[]; error: SupabaseErrorResult | null }>
>();

export function invalidateTreasuryBalancesCache(workshopId?: string): void {
  if (workshopId) {
    treasuryBalancesCache.delete(workshopId);
  } else {
    treasuryBalancesCache.clear();
  }
}

export async function getTreasuryBalancesFromSupabase(
  workshopId: string,
  forceRefresh = false
): Promise<{ data: SupabaseTreasuryBalance[]; error: SupabaseErrorResult | null }> {
  if (!workshopId) return { data: [], error: null };

  if (!forceRefresh) {
    const cached = treasuryBalancesCache.get(workshopId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
    const pending = treasuryBalancesInFlight.get(workshopId);
    if (pending) {
      return pending;
    }
  }

  const run = (async () => {
    try {
      const { data, error } = await supabase
        .from('treasury_balances')
        .select('*')
        .eq('workshop_id', workshopId);

      if (error) {
        return { data: [], error: getArabicSupabaseError(error) };
      }

      const balances: SupabaseTreasuryBalance[] = (data as SupabaseTreasuryBalance[]) || [];

      // Attempt to enrich with min_balance from treasuries table if column exists
      try {
        const { data: treasuriesData } = await supabase
          .from('treasuries')
          .select('id, min_balance')
          .eq('workshop_id', workshopId);

        if (treasuriesData && treasuriesData.length > 0) {
          const minMap = new Map<string, number>();
          treasuriesData.forEach((row: any) => {
            if (row.id && row.min_balance !== undefined && row.min_balance !== null) {
              minMap.set(row.id, Number(row.min_balance));
            }
          });

          balances.forEach((b) => {
            if (minMap.has(b.id)) {
              b.min_balance = minMap.get(b.id);
            }
          });
        }
      } catch {
        // Column might not exist yet; gracefully ignore
      }

      const result = { data: balances, error: null };
      treasuryBalancesCache.set(workshopId, {
        expiresAt: Date.now() + 12_000,
        result,
      });
      return result;
    } catch (err: any) {
      return { data: [], error: getArabicSupabaseError(err) };
    } finally {
      treasuryBalancesInFlight.delete(workshopId);
    }
  })();

  treasuryBalancesInFlight.set(workshopId, run);
  return run;
}

export async function getTreasuryChannelBalancesFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseTreasuryChannelBalance[]; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase
      .from('treasury_channel_balances')
      .select('*')
      .eq('workshop_id', workshopId);

    if (error) {
      return { data: [], error: getArabicSupabaseError(error) };
    }
    return { data: (data as SupabaseTreasuryChannelBalance[]) || [], error: null };
  } catch (err: any) {
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function getTreasuryTransactionsFromSupabase(
  treasuryId?: string,
  limit = 200,
  workshopId?: string
): Promise<{ data: SupabaseTreasuryTransaction[]; error: SupabaseErrorResult | null }> {
  try {
    let query = supabase
      .from('treasury_transactions')
      .select('*')
      .order('occurred_at', { ascending: false })
      .limit(limit);

    if (workshopId) {
      query = query.eq('workshop_id', workshopId);
    }

    if (treasuryId) {
      query = query.eq('treasury_id', treasuryId);
    }

    const { data, error } = await query;
    if (error) {
      return { data: [], error: getArabicSupabaseError(error) };
    }
    return { data: (data as SupabaseTreasuryTransaction[]) || [], error: null };
  } catch (err: any) {
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function updateTreasuryDetailsInSupabase(
  id: string,
  workshopId: string,
  updates: { name?: string; holder_name?: string; notes?: string; min_balance?: number }
): Promise<{ error: SupabaseErrorResult | null }> {
  try {
    const { error } = await supabase
      .from('treasuries')
      .update(updates)
      .eq('id', id)
      .eq('workshop_id', workshopId);

    if (error) {
      return { error: getArabicSupabaseError(error) };
    }
    return { error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

export async function updateTreasuryMinBalanceInSupabase(
  workshopId: string,
  treasuryId: string,
  minBalance: number
): Promise<{ error: SupabaseErrorResult | null }> {
  try {
    const { error } = await supabase
      .from('treasuries')
      .update({ min_balance: minBalance })
      .eq('id', treasuryId)
      .eq('workshop_id', workshopId);

    if (error) {
      return { error: getArabicSupabaseError(error) };
    }
    return { error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

export async function getTreasuryCategoriesFromSupabase(
  workshopId: string
): Promise<{ data: SupabaseTreasuryCategory[]; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase
      .from('treasury_categories')
      .select('*')
      .eq('workshop_id', workshopId)
      .order('created_at', { ascending: true });

    if (error) {
      return { data: [], error: getArabicSupabaseError(error) };
    }
    return { data: (data as SupabaseTreasuryCategory[]) || [], error: null };
  } catch (err: any) {
    return { data: [], error: getArabicSupabaseError(err) };
  }
}

export async function createTreasuryCategoryInSupabase(
  workshopId: string,
  categoryName: string,
  type: 'in' | 'out',
  notes?: string
): Promise<{ data: SupabaseTreasuryCategory | null; error: SupabaseErrorResult | null }> {
  try {
    const payload = {
      workshop_id: workshopId,
      category_name: categoryName.trim(),
      type,
      notes: notes?.trim() || null,
    };
    const { data, error } = await supabase
      .from('treasury_categories')
      .insert(payload)
      .select()
      .maybeSingle();

    if (error) {
      return { data: null, error: getArabicSupabaseError(error) };
    }
    return { data: data as SupabaseTreasuryCategory, error: null };
  } catch (err: any) {
    return { data: null, error: getArabicSupabaseError(err) };
  }
}

export async function deleteTreasuryCategoryInSupabase(
  workshopId: string,
  categoryId: string
): Promise<{ error: SupabaseErrorResult | null }> {
  try {
    const { error } = await supabase
      .from('treasury_categories')
      .delete()
      .eq('id', categoryId)
      .eq('workshop_id', workshopId);

    if (error) {
      return { error: getArabicSupabaseError(error) };
    }
    return { error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 1: create_treasury({ p_workshop, p_name, p_parent })
export async function rpcCreateTreasury(
  workshopId: string,
  name: string,
  parentId?: string | null
): Promise<{ data?: any; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('create_treasury', {
      p_workshop: workshopId,
      p_name: name.trim(),
      p_parent: parentId || null,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 2: treasury_deposit({ p_workshop, p_treasury, p_channel, p_amount, p_category, p_note })
export async function rpcTreasuryDeposit(
  workshopId: string,
  treasuryId: string,
  channel: PaymentChannel,
  amount: number,
  category: string,
  note?: string
): Promise<{ data?: any; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('treasury_deposit', {
      p_workshop: workshopId,
      p_treasury: treasuryId,
      p_channel: channel,
      p_amount: amount,
      p_category: category.trim(),
      p_note: note?.trim() || null,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 3: treasury_transfer({ p_workshop, p_from, p_from_channel, p_to, p_to_channel, p_amount, p_category, p_note })
// where p_category is one of: 'تحويل بين الخزن' | 'عهدة' | 'رد عهدة'
export async function rpcTreasuryTransfer(
  workshopId: string,
  fromId: string,
  fromChannel: PaymentChannel,
  toId: string,
  toChannel: PaymentChannel,
  amount: number,
  category: 'تحويل بين الخزن' | 'عهدة' | 'رد عهدة',
  note?: string
): Promise<{ data?: any; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('treasury_transfer', {
      p_workshop: workshopId,
      p_from: fromId,
      p_from_channel: fromChannel,
      p_to: toId,
      p_to_channel: toChannel,
      p_amount: amount,
      p_category: category,
      p_note: note?.trim() || null,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 4: issue_custody({ p_workshop, p_source, p_channel, p_holder, p_name, p_amount, p_note }) -> returns custody ID
export async function rpcIssueCustody(
  workshopId: string,
  sourceId: string,
  channel: PaymentChannel,
  holder: string,
  name: string,
  amount: number,
  note?: string
): Promise<{ data?: string; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('issue_custody', {
      p_workshop: workshopId,
      p_source: sourceId,
      p_channel: channel,
      p_holder: holder.trim(),
      p_name: name.trim() || `عهدة ${holder.trim()}`,
      p_amount: amount,
      p_note: note?.trim() || null,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 5: custody_settle({ p_workshop, p_custody, p_return_to, p_note })
export async function rpcCustodySettle(
  workshopId: string,
  custodyId: string,
  returnToId: string,
  note?: string
): Promise<{ data?: any; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('custody_settle', {
      p_workshop: workshopId,
      p_custody: custodyId,
      p_return_to: returnToId,
      p_note: note?.trim() || null,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// RPC 6: delete_treasury({ p_workshop, p_id })
export async function rpcDeleteTreasury(
  workshopId: string,
  treasuryId: string
): Promise<{ data?: any; error: SupabaseErrorResult | null }> {
  try {
    const { data, error } = await supabase.rpc('delete_treasury', {
      p_workshop: workshopId,
      p_id: treasuryId,
    });
    if (error) return { error: getArabicSupabaseError(error) };
    return { data, error: null };
  } catch (err: any) {
    return { error: getArabicSupabaseError(err) };
  }
}

// -------------------------------------------------------------
// Treasury & Categories SQL Migrations for Supabase PostgreSQL
// Formatted to avoid parser errors (such as: Expected: end of statement, found: EXISTS)
// -------------------------------------------------------------

/**
 * Standard PostgreSQL queries executing ALTER TABLE statements separately
 * (Bypasses web parser bugs with 'ADD COLUMN IF NOT EXISTS')
 */
export const TREASURY_SETUP_SQL_SEPARATE = `-- 1. إضافة عمود الحد الأدنى للرصيد إلى جدول الخزن
ALTER TABLE treasuries ADD COLUMN min_balance NUMERIC(14, 2) DEFAULT 0;

-- 2. إضافة عمود اسم التصنيف إلى جدول حركات الخزينة
ALTER TABLE safe_transactions ADD COLUMN category_name TEXT;

-- 3. إنشاء جدول تصنيفات الخزينة
CREATE TABLE IF NOT EXISTS treasury_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. فهرس لتسريع استعلامات تصنيفات الورشة
CREATE INDEX IF NOT EXISTS idx_treasury_categories_workshop ON treasury_categories(workshop_id);
`;

/**
 * Idempotent PL/pgSQL block using information_schema checks
 * (100% safe to run multiple times without duplicate_column errors or syntax issues)
 */
export const TREASURY_SETUP_SQL_IDEMPOTENT = `DO $$ 
BEGIN 
  -- 1. إضافة عمود min_balance في حال عدم وجوده
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'treasuries' AND column_name = 'min_balance'
  ) THEN
    ALTER TABLE treasuries ADD COLUMN min_balance NUMERIC(14, 2) DEFAULT 0;
  END IF;

  -- 2. إضافة عمود category_name في حال عدم وجوده
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'safe_transactions' AND column_name = 'category_name'
  ) THEN
    ALTER TABLE safe_transactions ADD COLUMN category_name TEXT;
  END IF;
END $$;

-- 3. إنشاء جدول تصنيفات الخزينة
CREATE TABLE IF NOT EXISTS treasury_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. فهرس لتسريع استعلامات تصنيفات الورشة
CREATE INDEX IF NOT EXISTS idx_treasury_categories_workshop ON treasury_categories(workshop_id);
`;


