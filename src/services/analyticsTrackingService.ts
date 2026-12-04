// ==============================================================================
// منظومة التحليلات الذكية الشاملة (Unified Real Analytics Engine)
// تتبّع فوري للزيارات، النقرات، الواتساب، الطلبات، مصادر الزيارات والتحويلات،
// الدول الجغرافية، الجمهور (النوع × الفئات العمرية)، وفلترة التواريخ المخصصة
// ==============================================================================

import {
  PACKAGE_FUNNELS_CATALOG,
  STANDALONE_FUNNELS_CATALOG,
  StandaloneFunnelKey,
} from '../data/packageFunnels';

export type AnalyticsTargetType = 'store' | 'supplier_store' | 'profile' | 'funnel' | 'product';

export type AnalyticsEventType =
  | 'store_view'
  | 'product_view'
  | 'whatsapp_click'
  | 'cart_add'
  | 'order_submit'
  | 'share_click'
  | 'profile_view'
  | 'profile_contact_click'
  | 'profile_showcase_click'
  | 'funnel_view'
  | 'funnel_cta_click'
  | 'funnel_signup';

export type AnalyticsVisitorGender = 'male' | 'female' | 'unknown';
export type AnalyticsAgeGroup = '18-24' | '25-34' | '35-44' | '45-54' | '55+' | 'unknown';
export type AnalyticsDatePreset = 'day' | 'week' | 'month' | 'custom';

export const ANALYTICS_AGE_BRACKETS: Array<'18-24' | '25-34' | '35-44' | '45-54' | '55+'> = [
  '18-24',
  '25-34',
  '35-44',
  '45-54',
  '55+',
];

export interface AnalyticsDateFilter {
  preset: AnalyticsDatePreset;
  /** YYYY-MM-DD (used when preset === 'custom') */
  fromDate?: string;
  /** YYYY-MM-DD (used when preset === 'custom') */
  toDate?: string;
}

export interface AnalyticsEventRecord {
  id: string;
  ts: number;
  targetType: AnalyticsTargetType;
  targetKey: string;
  targetLabel?: string;
  eventType: AnalyticsEventType;
  itemId?: string;
  itemTitle?: string;
  visitorName?: string;
  visitorRole?: string;
  source: string;
  device: 'mobile' | 'desktop';
  countryCode?: string;
  countryName?: string;
  city?: string;
  visitorGender?: AnalyticsVisitorGender;
  visitorAgeGroup?: AnalyticsAgeGroup;
  refCode?: string;
}

export interface AnalyticsDailyPoint {
  dateKey: string;
  label: string;
  views: number;
  clicks: number;
  conversions: number;
}

export interface AnalyticsTopItem {
  itemId: string;
  itemTitle: string;
  views: number;
  clicks: number;
  whatsappClicks: number;
  orders: number;
  totalScore: number;
}

export interface AnalyticsSourceStat {
  source: string;
  count: number;
  views: number;
  clicks: number;
  conversions: number;
  percent: number;
}

export interface AnalyticsCountryStat {
  countryCode: string;
  countryName: string;
  flag: string;
  views: number;
  clicks: number;
  conversions: number;
  total: number;
  percent: number;
}

export interface AnalyticsAgeGenderRow {
  ageGroup: '18-24' | '25-34' | '35-44' | '45-54' | '55+';
  labelAr: string;
  male: number;
  female: number;
  total: number;
  malePercent: number;
  femalePercent: number;
}

export interface AnalyticsDemographicsSummary {
  knownTotal: number;
  unknownTotal: number;
  maleCount: number;
  femaleCount: number;
  malePercent: number;
  femalePercent: number;
  ageGroups: AnalyticsAgeGenderRow[];
}

export interface AnalyticsFunnelRow {
  funnelKey: string;
  path: string;
  labelAr: string;
  category: 'artisan' | 'supplier' | 'standalone';
  views: number;
  ctaClicks: number;
  signups: number;
  shares: number;
  conversionRate: number;
  topSource: string;
}

export interface AnalyticsTargetLeaderboardRow {
  targetType: AnalyticsTargetType;
  targetKey: string;
  targetLabel: string;
  views: number;
  clicks: number;
  whatsappClicks: number;
  orders: number;
  lastActivityTs: number;
}

export interface AnalyticsSummaryResponse {
  days: number;
  preset: AnalyticsDatePreset;
  fromDate: string;
  toDate: string;
  rangeLabelAr: string;
  totalViews: number;
  totalClicks: number;
  whatsappClicks: number;
  ordersOrSignups: number;
  shares: number;
  conversionRate: number;
  mobilePercent: number;
  desktopPercent: number;
  dailySeries: AnalyticsDailyPoint[];
  sources: AnalyticsSourceStat[];
  countries: AnalyticsCountryStat[];
  demographics: AnalyticsDemographicsSummary;
  topItems: AnalyticsTopItem[];
  recentFeed: AnalyticsEventRecord[];
  /** مخصّص للسوبر أدمن */
  funnelRows?: AnalyticsFunnelRow[];
  topArtisanStores?: AnalyticsTargetLeaderboardRow[];
  topSupplierStores?: AnalyticsTargetLeaderboardRow[];
  topProfiles?: AnalyticsTargetLeaderboardRow[];
}

const LOCAL_EVENTS_KEY = 'alshams_analytics_events_v1';
const SESSION_SOURCE_KEY = 'alshams_analytics_session_source_v1';
const SESSION_DEMO_KEY = 'alshams_analytics_session_demo_v1';
const MAX_LOCAL_EVENTS = 1500;
const DEDUP_WINDOW_MS = 25_000;
const recentViewSessionMap = new Map<string, number>();

const ARABIC_COUNTRY_NAMES: Record<string, string> = {
  EG: 'مصر',
  SA: 'السعودية',
  KW: 'الكويت',
  AE: 'الإمارات',
  QA: 'قطر',
  BH: 'البحرين',
  OM: 'عُمان',
  JO: 'الأردن',
  PS: 'فلسطين',
  LB: 'لبنان',
  IQ: 'العراق',
  SY: 'سوريا',
  YE: 'اليمن',
  MA: 'المغرب',
  DZ: 'الجزائر',
  TN: 'تونس',
  LY: 'ليبيا',
  SD: 'السودان',
  MR: 'موريتانيا',
  SO: 'الصومال',
  US: 'الولايات المتحدة',
  GB: 'المملكة المتحدة',
  DE: 'ألمانيا',
  FR: 'فرنسا',
  IT: 'إيطاليا',
  ES: 'إسبانيا',
  NL: 'هولندا',
  BE: 'بلجيكا',
  SE: 'السويد',
  CH: 'سويسرا',
  AT: 'النمسا',
  CA: 'كندا',
  AU: 'أستراليا',
  TR: 'تركيا',
  MY: 'ماليزيا',
  ID: 'إندونيسيا',
  IN: 'الهند',
  PK: 'باكستان',
  BR: 'البرازيل',
  RU: 'روسيا',
  CN: 'الصين',
  JP: 'اليابان',
  KR: 'كوريا الجنوبية',
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Cairo': 'EG',
  'Asia/Riyadh': 'SA',
  'Asia/Kuwait': 'KW',
  'Asia/Dubai': 'AE',
  'Asia/Qatar': 'QA',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'Asia/Amman': 'JO',
  'Asia/Gaza': 'PS',
  'Asia/Hebron': 'PS',
  'Asia/Beirut': 'LB',
  'Asia/Baghdad': 'IQ',
  'Asia/Damascus': 'SY',
  'Asia/Aden': 'YE',
  'Africa/Casablanca': 'MA',
  'Africa/Algiers': 'DZ',
  'Africa/Tunis': 'TN',
  'Africa/Tripoli': 'LY',
  'Africa/Khartoum': 'SD',
  'Europe/London': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Rome': 'IT',
  'Europe/Madrid': 'ES',
  'Europe/Amsterdam': 'NL',
  'Europe/Istanbul': 'TR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Toronto': 'CA',
  'Australia/Sydney': 'AU',
};

export function countryCodeToFlag(code: string): string {
  const clean = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '🌍';
  return String.fromCodePoint(
    0x1f1e6 + clean.charCodeAt(0) - 65,
    0x1f1e6 + clean.charCodeAt(1) - 65
  );
}

export function resolveCountryMeta(rawCode?: string, fallbackName?: string): {
  code: string;
  name: string;
  flag: string;
} {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code || code === 'XX' || code === 'T1' || !/^[A-Z]{2}$/.test(code)) {
    return { code: 'UN', name: fallbackName || 'غير محدد', flag: '🌍' };
  }
  let name = ARABIC_COUNTRY_NAMES[code] || fallbackName || '';
  if (!name && typeof Intl !== 'undefined' && typeof (Intl as any).DisplayNames === 'function') {
    try {
      const dn = new Intl.DisplayNames(['ar'], { type: 'region' });
      name = dn.of(code) || code;
    } catch {
      name = code;
    }
  }
  return {
    code,
    name: name || code,
    flag: countryCodeToFlag(code),
  };
}

export function detectClientCountryFallback(): { countryCode: string; countryName: string } {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const mapped = TIMEZONE_TO_COUNTRY[tz];
    if (mapped) {
      const meta = resolveCountryMeta(mapped);
      return { countryCode: meta.code, countryName: meta.name };
    }
  } catch {}
  return { countryCode: '', countryName: '' };
}

function classifySourceFromUrlAndReferrer(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const utm = (params.get('utm_source') || params.get('src') || params.get('source') || '')
      .toLowerCase()
      .trim();

    // Paid / platform click IDs (100% accurate attribution even when referrer is stripped)
    if (params.get('gclid') || params.get('gbraid') || params.get('wbraid') || utm.includes('google') || utm === 'gads') {
      return 'جوجل';
    }
    if (params.get('fbclid') || utm.includes('fb') || utm.includes('facebook') || utm.includes('meta')) {
      return 'فيسبوك';
    }
    if (params.get('ttclid') || utm.includes('tiktok') || utm === 'tt') {
      return 'تيك توك';
    }
    if (params.get('igshid') || utm.includes('ig') || utm.includes('insta')) {
      return 'إنستجرام';
    }
    if (utm.includes('wa') || utm.includes('whatsapp')) {
      return 'واتساب';
    }
    if (utm.includes('tg') || utm.includes('telegram')) {
      return 'تيليجرام';
    }
    if (utm.includes('yt') || utm.includes('youtube')) {
      return 'يوتيوب';
    }
    if (params.get('twclid') || utm.includes('twitter') || utm === 'x') {
      return 'إكس (تويتر)';
    }
    if (params.get('sclid') || utm.includes('snap')) {
      return 'سناب شات';
    }
    if (params.get('ref')) {
      return 'رابط إحالة عضو';
    }
    if (utm) {
      return 'مصادر أخرى';
    }

    const ref = (document.referrer || '').toLowerCase();
    if (!ref) return null;
    if (ref.includes('google.') || ref.includes('googlesyndication') || ref.includes('googleadservices')) {
      return 'جوجل';
    }
    if (ref.includes('facebook.') || ref.includes('fb.com') || ref.includes('fb.me') || ref.includes('messenger.')) {
      return 'فيسبوك';
    }
    if (ref.includes('tiktok.')) return 'تيك توك';
    if (ref.includes('instagram.') || ref.includes('ig.me')) return 'إنستجرام';
    if (ref.includes('whatsapp') || ref.includes('wa.me')) return 'واتساب';
    if (ref.includes('t.me') || ref.includes('telegram')) return 'تيليجرام';
    if (ref.includes('youtube.') || ref.includes('youtu.be')) return 'يوتيوب';
    if (ref.includes('t.co') || ref.includes('twitter.') || ref.includes('x.com')) return 'إكس (تويتر)';
    if (ref.includes('snapchat.')) return 'سناب شات';
    if (ref.includes(window.location.hostname.toLowerCase())) return 'من داخل المنظومة';
    return 'مصادر أخرى';
  } catch {
    return null;
  }
}

export function detectTrafficSource(): string {
  if (typeof window === 'undefined') return 'مباشر';
  const fresh = classifySourceFromUrlAndReferrer();
  try {
    // Keep external campaign/social attribution sticky across the visitor's session so product clicks & orders credit the true ad/platform source
    if (fresh && fresh !== 'من داخل المنظومة') {
      sessionStorage.setItem(SESSION_SOURCE_KEY, fresh);
      return fresh;
    }
    const sticky = sessionStorage.getItem(SESSION_SOURCE_KEY);
    if (sticky) return sticky;
  } catch {}
  return fresh || 'مباشر';
}

export function detectDeviceType(): 'mobile' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/android|iphone|ipad|ipod|mobile/i.test(ua) || window.innerWidth < 768) {
    return 'mobile';
  }
  return 'desktop';
}

function normalizeGender(val: any): AnalyticsVisitorGender {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'male' || s === 'm' || s === 'ذكر' || s === 'رجال') return 'male';
  if (s === 'female' || s === 'f' || s === 'أنثى' || s === 'انثى' || s === 'نساء') return 'female';
  return 'unknown';
}

function normalizeAgeGroup(val: any): AnalyticsAgeGroup {
  const s = String(val || '').trim();
  if (s === '18-24' || s === '25-34' || s === '35-44' || s === '45-54' || s === '55+') return s;
  const num = Number(s);
  if (Number.isFinite(num) && num >= 13 && num <= 100) {
    if (num <= 24) return '18-24';
    if (num <= 34) return '25-34';
    if (num <= 44) return '35-44';
    if (num <= 54) return '45-54';
    return '55+';
  }
  return 'unknown';
}

function resolveVisitorDemographics(): {
  visitorGender: AnalyticsVisitorGender;
  visitorAgeGroup: AnalyticsAgeGroup;
} {
  if (typeof window === 'undefined') {
    return { visitorGender: 'unknown', visitorAgeGroup: 'unknown' };
  }
  let g: AnalyticsVisitorGender = 'unknown';
  let a: AnalyticsAgeGroup = 'unknown';

  // 1) Ad campaign UTM demographic tags (e.g., ?utm_gender=female&utm_age=25-34) — persisted per session
  try {
    const params = new URLSearchParams(window.location.search || '');
    const ug = normalizeGender(params.get('utm_gender') || params.get('gender'));
    const ua = normalizeAgeGroup(params.get('utm_age') || params.get('age_group'));
    if (ug !== 'unknown' || ua !== 'unknown') {
      sessionStorage.setItem(SESSION_DEMO_KEY, JSON.stringify({ g: ug, a: ua }));
      g = ug;
      a = ua;
    } else {
      const saved = sessionStorage.getItem(SESSION_DEMO_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        g = normalizeGender(parsed?.g);
        a = normalizeAgeGroup(parsed?.a);
      }
    }
  } catch {}

  // 2) Registered customer session (optional gender & age group chosen by customer)
  if (g === 'unknown' || a === 'unknown') {
    try {
      const rawCust = localStorage.getItem('alshams_customer_session');
      if (rawCust) {
        const c = JSON.parse(rawCust);
        if (g === 'unknown') g = normalizeGender(c?.gender);
        if (a === 'unknown') a = normalizeAgeGroup(c?.ageGroup);
      }
    } catch {}
  }

  // 3) Logged-in member profile (if gender/ageGroup exists)
  if (g === 'unknown' || a === 'unknown') {
    try {
      const rawProf = localStorage.getItem('alshams_profile');
      if (rawProf) {
        const p = JSON.parse(rawProf);
        if (g === 'unknown') g = normalizeGender(p?.gender);
        if (a === 'unknown') a = normalizeAgeGroup(p?.ageGroup);
      }
    } catch {}
  }

  return { visitorGender: g, visitorAgeGroup: a };
}

function resolveCurrentVisitorIdentity(): { name: string; role: string } {
  if (typeof window === 'undefined') return { name: 'زائر مباشر', role: 'visitor' };
  try {
    const rawCust = localStorage.getItem('alshams_customer_session');
    if (rawCust) {
      const c = JSON.parse(rawCust);
      const cname = String(c?.name || '').trim();
      if (cname) return { name: cname.slice(0, 60), role: 'عميل مسجّل' };
    }
  } catch {}
  try {
    const raw = localStorage.getItem('alshams_profile');
    if (raw) {
      const p = JSON.parse(raw);
      const name = String(p?.brandName || p?.artistName || p?.ownerName || '').trim();
      if (name) {
        const role =
          p?.accountRole === 'supplier'
            ? 'مورد'
            : p?.role === 'superadmin'
            ? 'إدارة'
            : 'فنان/ورشة';
        return { name: name.slice(0, 60), role };
      }
    }
  } catch {}
  return { name: 'زائر مباشر', role: 'زائر' };
}

function readLocalEvents(): AnalyticsEventRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalEvent(ev: AnalyticsEventRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const list = readLocalEvents();
    list.push(ev);
    const trimmed = list.length > MAX_LOCAL_EVENTS ? list.slice(list.length - MAX_LOCAL_EVENTS) : list;
    localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function trackAnalyticsEvent(input: {
  targetType: AnalyticsTargetType;
  targetKey: string;
  targetLabel?: string;
  eventType: AnalyticsEventType;
  itemId?: string;
  itemTitle?: string;
  refCode?: string;
  skipDedup?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const cleanKey = String(input.targetKey || '').trim().toLowerCase();
  if (!cleanKey) return;

  // منع تكرار تسجيل المشاهدة عند إعادة الرندر السريع خلال 25 ثانية
  const isViewEvent =
    input.eventType === 'store_view' ||
    input.eventType === 'profile_view' ||
    input.eventType === 'funnel_view' ||
    input.eventType === 'product_view';

  if (isViewEvent && !input.skipDedup) {
    const dedupKey = `${input.targetType}|${cleanKey}|${input.eventType}|${input.itemId || ''}`;
    const lastTs = recentViewSessionMap.get(dedupKey) || 0;
    if (Date.now() - lastTs < DEDUP_WINDOW_MS) {
      return;
    }
    recentViewSessionMap.set(dedupKey, Date.now());
  }

  const visitor = resolveCurrentVisitorIdentity();
  const demo = resolveVisitorDemographics();
  const clientGeo = detectClientCountryFallback();

  const ev: AnalyticsEventRecord = {
    id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
    targetType: input.targetType,
    targetKey: cleanKey,
    targetLabel: input.targetLabel?.trim().slice(0, 80),
    eventType: input.eventType,
    itemId: input.itemId?.trim().slice(0, 80),
    itemTitle: input.itemTitle?.trim().slice(0, 100),
    visitorName: visitor.name,
    visitorRole: visitor.role,
    source: detectTrafficSource(),
    device: detectDeviceType(),
    countryCode: clientGeo.countryCode || undefined,
    countryName: clientGeo.countryName || undefined,
    visitorGender: demo.visitorGender,
    visitorAgeGroup: demo.visitorAgeGroup,
    refCode: input.refCode?.trim().slice(0, 40),
  };

  writeLocalEvent(ev);

  // إرسال غير معطّل للسحابة (Cloudflare Worker يُضيف كود الدولة الحقيقي من request.cf.country تلقائياً)
  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ev),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export function getLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatArabicDayLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function resolveDateWindow(options: {
  days?: number;
  preset?: AnalyticsDatePreset;
  fromDate?: string;
  toDate?: string;
}): {
  startTs: number;
  endTs: number;
  days: number;
  preset: AnalyticsDatePreset;
  fromDate: string;
  toDate: string;
  rangeLabelAr: string;
} {
  const now = new Date();
  const todayKey = getLocalDateKey(now.getTime());

  if (options.preset === 'custom' && (options.fromDate || options.toDate)) {
    const rawFrom = (options.fromDate || options.toDate || todayKey).trim();
    const rawTo = (options.toDate || options.fromDate || todayKey).trim();
    const fromKey = rawFrom <= rawTo ? rawFrom : rawTo;
    const toKey = rawFrom <= rawTo ? rawTo : rawFrom;

    const startObj = new Date(`${fromKey}T00:00:00`);
    const endObj = new Date(`${toKey}T23:59:59.999`);
    const startTs = Number.isFinite(startObj.getTime()) ? startObj.getTime() : Date.now() - 30 * 864e5;
    const endTs = Number.isFinite(endObj.getTime()) ? endObj.getTime() : Date.now();
    const spanDays = Math.max(1, Math.min(365, Math.round((endTs - startTs) / 864e5) + 1));

    return {
      startTs,
      endTs,
      days: spanDays,
      preset: 'custom',
      fromDate: fromKey,
      toDate: toKey,
      rangeLabelAr: fromKey === toKey ? `يوم ${fromKey}` : `من ${fromKey} إلى ${toKey}`,
    };
  }

  const preset: AnalyticsDatePreset =
    options.preset ||
    (options.days === 1 ? 'day' : options.days === 7 ? 'week' : 'month');

  if (preset === 'day') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    return {
      startTs: startOfToday,
      endTs: now.getTime(),
      days: 1,
      preset: 'day',
      fromDate: todayKey,
      toDate: todayKey,
      rangeLabelAr: 'اليوم',
    };
  }

  const daysCount = preset === 'week' ? 7 : Math.min(Math.max(Number(options.days || 30), 1), 365);
  const startDate = new Date(now.getTime() - (daysCount - 1) * 864e5);
  const startTs = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate(),
    0,
    0,
    0,
    0
  ).getTime();

  return {
    startTs,
    endTs: now.getTime(),
    days: daysCount,
    preset,
    fromDate: getLocalDateKey(startTs),
    toDate: todayKey,
    rangeLabelAr: preset === 'week' ? 'آخر 7 أيام (أسبوع)' : `آخر ${daysCount} يوماً`,
  };
}

const AGE_BRACKET_LABELS: Record<'18-24' | '25-34' | '35-44' | '45-54' | '55+', string> = {
  '18-24': '18 – 24 سنة',
  '25-34': '25 – 34 سنة',
  '35-44': '35 – 44 سنة',
  '45-54': '45 – 54 سنة',
  '55+': '55+ سنة',
};

export function buildAnalyticsSummaryFromEvents(
  events: AnalyticsEventRecord[],
  options: {
    scope: 'store' | 'supplier_store' | 'profile' | 'admin';
    targetKey?: string;
    days?: number;
    preset?: AnalyticsDatePreset;
    fromDate?: string;
    toDate?: string;
  }
): AnalyticsSummaryResponse {
  const windowInfo = resolveDateWindow(options);
  const normalizedTarget = (options.targetKey || '').trim().toLowerCase();

  // تصفية الأحداث حسب النطاق والفترة الزمنية الدقيقة
  const scoped = events.filter((ev) => {
    if (!ev || typeof ev.ts !== 'number') return false;
    if (ev.ts < windowInfo.startTs || ev.ts > windowInfo.endTs) return false;
    if (options.scope === 'admin') return true;
    if (options.scope === 'store') {
      return (
        (ev.targetType === 'store' || ev.targetType === 'product') &&
        ev.targetKey === normalizedTarget
      );
    }
    if (options.scope === 'supplier_store') {
      return (
        (ev.targetType === 'supplier_store' || ev.targetType === 'product') &&
        ev.targetKey === normalizedTarget
      );
    }
    if (options.scope === 'profile') {
      return ev.targetType === 'profile' && ev.targetKey === normalizedTarget;
    }
    return false;
  });

  // بناء سلسلة الأيام للرسم البياني (بحد أقصى 16 عموداً واضحاً داخل الفترة المختارة)
  const dayBuckets = new Map<string, AnalyticsDailyPoint>();
  const chartDaysCount = Math.min(windowInfo.days, 16);
  for (let i = chartDaysCount - 1; i >= 0; i--) {
    const dk = getLocalDateKey(windowInfo.endTs - i * 864e5);
    dayBuckets.set(dk, {
      dateKey: dk,
      label: formatArabicDayLabel(dk),
      views: 0,
      clicks: 0,
      conversions: 0,
    });
  }

  let totalViews = 0;
  let totalClicks = 0;
  let whatsappClicks = 0;
  let ordersOrSignups = 0;
  let shares = 0;
  let mobileCount = 0;
  let desktopCount = 0;

  const sourceMap = new Map<
    string,
    { count: number; views: number; clicks: number; conversions: number }
  >();
  const countryMap = new Map<
    string,
    {
      countryCode: string;
      countryName: string;
      flag: string;
      views: number;
      clicks: number;
      conversions: number;
      total: number;
    }
  >();
  const itemMap = new Map<string, AnalyticsTopItem>();

  let maleCount = 0;
  let femaleCount = 0;
  let unknownDemoCount = 0;
  const ageAcc: Record<
    '18-24' | '25-34' | '35-44' | '45-54' | '55+',
    { male: number; female: number }
  > = {
    '18-24': { male: 0, female: 0 },
    '25-34': { male: 0, female: 0 },
    '35-44': { male: 0, female: 0 },
    '45-54': { male: 0, female: 0 },
    '55+': { male: 0, female: 0 },
  };

  for (const ev of scoped) {
    const dk = getLocalDateKey(ev.ts);
    const bucket = dayBuckets.get(dk);

    const isView =
      ev.eventType === 'store_view' ||
      ev.eventType === 'profile_view' ||
      ev.eventType === 'funnel_view';
    const isConversion =
      ev.eventType === 'order_submit' ||
      ev.eventType === 'funnel_signup';
    const isWhatsapp = ev.eventType === 'whatsapp_click';
    const isShare = ev.eventType === 'share_click';
    const isClick =
      ev.eventType === 'product_view' ||
      ev.eventType === 'whatsapp_click' ||
      ev.eventType === 'cart_add' ||
      ev.eventType === 'profile_contact_click' ||
      ev.eventType === 'profile_showcase_click' ||
      ev.eventType === 'funnel_cta_click' ||
      ev.eventType === 'share_click';

    if (isView) {
      totalViews++;
      if (bucket) bucket.views++;
    }
    if (isClick) {
      totalClicks++;
      if (bucket) bucket.clicks++;
    }
    if (isWhatsapp) whatsappClicks++;
    if (isShare) shares++;
    if (isConversion) {
      ordersOrSignups++;
      if (bucket) bucket.conversions++;
    }

    if (ev.device === 'mobile') mobileCount++;
    else desktopCount++;

    // 1) Traffic Source Breakdown (Views + Clicks + Conversions)
    const src = ev.source || 'مباشر';
    const srcAcc = sourceMap.get(src) || { count: 0, views: 0, clicks: 0, conversions: 0 };
    srcAcc.count++;
    if (isView) srcAcc.views++;
    if (isClick) srcAcc.clicks++;
    if (isConversion) srcAcc.conversions++;
    sourceMap.set(src, srcAcc);

    // 2) Country Breakdown (Worldwide via Cloudflare Edge + fallback)
    const cMeta = resolveCountryMeta(ev.countryCode, ev.countryName);
    const cAcc = countryMap.get(cMeta.code) || {
      countryCode: cMeta.code,
      countryName: cMeta.name,
      flag: cMeta.flag,
      views: 0,
      clicks: 0,
      conversions: 0,
      total: 0,
    };
    cAcc.total++;
    if (isView) cAcc.views++;
    if (isClick) cAcc.clicks++;
    if (isConversion) cAcc.conversions++;
    countryMap.set(cMeta.code, cAcc);

    // 3) Real Audience Demographics (Gender × Age Groups)
    const g = normalizeGender(ev.visitorGender);
    const ag = normalizeAgeGroup(ev.visitorAgeGroup);
    if (g === 'male') {
      maleCount++;
      if (ag !== 'unknown') ageAcc[ag].male++;
    } else if (g === 'female') {
      femaleCount++;
      if (ag !== 'unknown') ageAcc[ag].female++;
    } else {
      unknownDemoCount++;
    }

    // 4) Top Products / Items
    if (ev.itemId || ev.itemTitle) {
      const iKey = ev.itemId || ev.itemTitle || 'item';
      const cur = itemMap.get(iKey) || {
        itemId: iKey,
        itemTitle: ev.itemTitle || ev.itemId || 'عنصر',
        views: 0,
        clicks: 0,
        whatsappClicks: 0,
        orders: 0,
        totalScore: 0,
      };
      if (ev.eventType === 'product_view') cur.views++;
      else if (ev.eventType === 'whatsapp_click') cur.whatsappClicks++;
      else if (ev.eventType === 'order_submit') cur.orders++;
      else cur.clicks++;
      cur.totalScore = cur.views + cur.clicks * 2 + cur.whatsappClicks * 3 + cur.orders * 5;
      if (ev.itemTitle) cur.itemTitle = ev.itemTitle;
      itemMap.set(iKey, cur);
    }
  }

  const totalDevices = Math.max(1, mobileCount + desktopCount);
  const mobilePercent = Math.round((mobileCount / totalDevices) * 100);
  const desktopPercent = mobileCount + desktopCount === 0 ? 0 : 100 - mobilePercent;

  const totalSourceEvents = Math.max(1, scoped.length);
  const sources: AnalyticsSourceStat[] = Array.from(sourceMap.entries())
    .map(([source, stat]) => ({
      source,
      count: stat.count,
      views: stat.views,
      clicks: stat.clicks,
      conversions: stat.conversions,
      percent: Math.round((stat.count / totalSourceEvents) * 100),
    }))
    .sort((a, b) => b.conversions * 5 + b.count - (a.conversions * 5 + a.count))
    .slice(0, 10);

  const countries: AnalyticsCountryStat[] = Array.from(countryMap.values())
    .map((c) => ({
      ...c,
      percent: Math.round((c.total / totalSourceEvents) * 100),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  const knownDemoTotal = maleCount + femaleCount;
  const ageGroups: AnalyticsAgeGenderRow[] = ANALYTICS_AGE_BRACKETS.map((bracket) => {
    const m = ageAcc[bracket].male;
    const f = ageAcc[bracket].female;
    const t = m + f;
    return {
      ageGroup: bracket,
      labelAr: AGE_BRACKET_LABELS[bracket],
      male: m,
      female: f,
      total: t,
      malePercent: knownDemoTotal > 0 ? Math.round((m / knownDemoTotal) * 100) : 0,
      femalePercent: knownDemoTotal > 0 ? Math.round((f / knownDemoTotal) * 100) : 0,
    };
  });

  const demographics: AnalyticsDemographicsSummary = {
    knownTotal: knownDemoTotal,
    unknownTotal: unknownDemoCount,
    maleCount,
    femaleCount,
    malePercent: knownDemoTotal > 0 ? Math.round((maleCount / knownDemoTotal) * 100) : 0,
    femalePercent: knownDemoTotal > 0 ? Math.round((femaleCount / knownDemoTotal) * 100) : 0,
    ageGroups,
  };

  const topItems = Array.from(itemMap.values())
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 12);

  const denom = Math.max(1, totalViews);
  const conversionBase =
    options.scope === 'profile'
      ? totalClicks
      : ordersOrSignups > 0
      ? ordersOrSignups
      : whatsappClicks;
  const conversionRate =
    totalViews > 0 ? Math.min(100, Math.round((conversionBase / denom) * 1000) / 10) : 0;

  const recentFeed = [...scoped].sort((a, b) => b.ts - a.ts).slice(0, 30);

  const result: AnalyticsSummaryResponse = {
    days: windowInfo.days,
    preset: windowInfo.preset,
    fromDate: windowInfo.fromDate,
    toDate: windowInfo.toDate,
    rangeLabelAr: windowInfo.rangeLabelAr,
    totalViews,
    totalClicks,
    whatsappClicks,
    ordersOrSignups,
    shares,
    conversionRate,
    mobilePercent,
    desktopPercent,
    dailySeries: Array.from(dayBuckets.values()),
    sources,
    countries,
    demographics,
    topItems,
    recentFeed,
  };

  // تجميع إحصائيات السوبر أدمن الشاملة (روابط الحملات + المتاجر + الملفات الشخصية)
  if (options.scope === 'admin') {
    const allKnownFunnels: Array<{
      funnelKey: string;
      path: string;
      labelAr: string;
      category: 'artisan' | 'supplier' | 'standalone';
    }> = [
      ...(
        [
          'about',
          'free_calculator',
          'falcon',
          'shamousa',
          'main',
          'market',
          'suppliers_market',
        ] as StandaloneFunnelKey[]
      ).map((k) => ({
        funnelKey: STANDALONE_FUNNELS_CATALOG[k].key.toLowerCase(),
        path: STANDALONE_FUNNELS_CATALOG[k].path,
        labelAr: STANDALONE_FUNNELS_CATALOG[k].shortLabelAr,
        category: 'standalone' as const,
      })),
      ...PACKAGE_FUNNELS_CATALOG.map((f) => ({
        funnelKey: f.key.toLowerCase(),
        path: f.path,
        labelAr: `${f.role === 'supplier' ? 'مورد:' : 'فنان:'} ${f.shortLabelAr}`,
        category: f.role,
      })),
    ];

    const funnelAcc = new Map<
      string,
      {
        views: number;
        ctaClicks: number;
        signups: number;
        shares: number;
        sources: Map<string, number>;
      }
    >();

    const storeAcc = new Map<string, AnalyticsTargetLeaderboardRow>();
    const supplierAcc = new Map<string, AnalyticsTargetLeaderboardRow>();
    const profileAcc = new Map<string, AnalyticsTargetLeaderboardRow>();

    for (const ev of scoped) {
      if (ev.targetType === 'funnel') {
        const fk = ev.targetKey.toLowerCase();
        const cur = funnelAcc.get(fk) || {
          views: 0,
          ctaClicks: 0,
          signups: 0,
          shares: 0,
          sources: new Map<string, number>(),
        };
        if (ev.eventType === 'funnel_view') cur.views++;
        else if (ev.eventType === 'funnel_cta_click') cur.ctaClicks++;
        else if (ev.eventType === 'funnel_signup') cur.signups++;
        else if (ev.eventType === 'share_click') cur.shares++;
        cur.sources.set(ev.source || 'مباشر', (cur.sources.get(ev.source || 'مباشر') || 0) + 1);
        funnelAcc.set(fk, cur);
      } else if (ev.targetType === 'store' || ev.targetType === 'supplier_store' || ev.targetType === 'profile') {
        const mapRef =
          ev.targetType === 'store'
            ? storeAcc
            : ev.targetType === 'supplier_store'
            ? supplierAcc
            : profileAcc;
        const cur = mapRef.get(ev.targetKey) || {
          targetType: ev.targetType,
          targetKey: ev.targetKey,
          targetLabel: ev.targetLabel || ev.targetKey,
          views: 0,
          clicks: 0,
          whatsappClicks: 0,
          orders: 0,
          lastActivityTs: ev.ts,
        };
        if (ev.eventType === 'store_view' || ev.eventType === 'profile_view') cur.views++;
        else if (ev.eventType === 'whatsapp_click') cur.whatsappClicks++;
        else if (ev.eventType === 'order_submit') cur.orders++;
        else cur.clicks++;
        if (ev.targetLabel) cur.targetLabel = ev.targetLabel;
        if (ev.ts > cur.lastActivityTs) cur.lastActivityTs = ev.ts;
        mapRef.set(ev.targetKey, cur);
      }
    }

    result.funnelRows = allKnownFunnels
      .map((meta) => {
        const st = funnelAcc.get(meta.funnelKey);
        const views = st?.views || 0;
        const ctaClicks = st?.ctaClicks || 0;
        const signups = st?.signups || 0;
        const fShares = st?.shares || 0;
        let topSource = '—';
        if (st && st.sources.size > 0) {
          topSource = Array.from(st.sources.entries()).sort((a, b) => b[1] - a[1])[0][0];
        }
        const convNum = signups > 0 ? signups : ctaClicks;
        const conversionRate = views > 0 ? Math.min(100, Math.round((convNum / views) * 1000) / 10) : 0;
        return {
          ...meta,
          views,
          ctaClicks,
          signups,
          shares: fShares,
          conversionRate,
          topSource,
        };
      })
      .sort((a, b) => b.signups * 5 + b.ctaClicks * 2 + b.views - (a.signups * 5 + a.ctaClicks * 2 + a.views));

    result.topArtisanStores = Array.from(storeAcc.values())
      .sort((a, b) => b.views + b.clicks * 2 + b.orders * 4 - (a.views + a.clicks * 2 + a.orders * 4))
      .slice(0, 12);

    result.topSupplierStores = Array.from(supplierAcc.values())
      .sort((a, b) => b.views + b.clicks * 2 + b.orders * 4 - (a.views + a.clicks * 2 + a.orders * 4))
      .slice(0, 12);

    result.topProfiles = Array.from(profileAcc.values())
      .sort((a, b) => b.views + b.clicks * 2 - (a.views + a.clicks * 2))
      .slice(0, 12);
  }

  return result;
}

export async function fetchAnalyticsSummary(options: {
  scope: 'store' | 'supplier_store' | 'profile' | 'admin';
  targetKey?: string;
  days?: number;
  preset?: AnalyticsDatePreset;
  fromDate?: string;
  toDate?: string;
}): Promise<AnalyticsSummaryResponse> {
  const windowInfo = resolveDateWindow(options);
  const localEvents = readLocalEvents();
  let cloudEvents: AnalyticsEventRecord[] = [];

  try {
    const qs = new URLSearchParams({
      scope: options.scope,
      days: String(windowInfo.days),
      fromTs: String(windowInfo.startTs),
      toTs: String(windowInfo.endTs),
      ...(options.targetKey ? { targetKey: options.targetKey } : {}),
    });
    const res = await fetch(`/api/analytics/summary?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.events)) {
        cloudEvents = data.events;
      }
    }
  } catch {
    // Fallback cleanly to local events
  }

  // دمج الأحداث السحابية والمحلية بدون أي تكرار (بواسطة id — مع أولوية بيانات السحابة لأنها تحمل دولة Cloudflare الحقيقية)
  const mergedMap = new Map<string, AnalyticsEventRecord>();
  for (const ev of localEvents) {
    if (ev && ev.id) mergedMap.set(ev.id, ev);
  }
  for (const ev of cloudEvents) {
    if (ev && ev.id) mergedMap.set(ev.id, ev);
  }

  return buildAnalyticsSummaryFromEvents(Array.from(mergedMap.values()), options);
}

export function formatAnalyticsEventLabelAr(eventType: AnalyticsEventType): string {
  switch (eventType) {
    case 'store_view':
      return 'زيارة للمتجر';
    case 'product_view':
      return 'مشاهدة منتج';
    case 'whatsapp_click':
      return 'نقرة تواصل واتساب';
    case 'cart_add':
      return 'إضافة لسلة المشتريات';
    case 'order_submit':
      return 'تأكيد طلب شراء';
    case 'share_click':
      return 'مشاركة الرابط';
    case 'profile_view':
      return 'مشاهدة الصفحة الشخصية';
    case 'profile_contact_click':
      return 'نقرة على زر التواصل / المتجر';
    case 'profile_showcase_click':
      return 'تفاعل مع عمل في المعرض';
    case 'funnel_view':
      return 'زيارة رابط حملة / باقة';
    case 'funnel_cta_click':
      return 'نقرة زر «ابدأ الآن»';
    case 'funnel_signup':
      return 'تسجيل حساب جديد من الرابط';
    default:
      return 'تفاعل';
  }
}
