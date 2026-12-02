// ==============================================================================
// منظومة التحليلات الذكية الشاملة (Unified Real Analytics Engine)
// تتبّع فوري للزيارات، النقرات، الواتساب، الطلبات، الملفات الشخصية، وروابط الحملات والباقات
// مزامنة سحابية عبر /api/analytics/event و /api/analytics/summary + تخزين محلي فوري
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
  percent: number;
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
  topItems: AnalyticsTopItem[];
  recentFeed: AnalyticsEventRecord[];
  /** مخصّص للسوبر أدمن */
  funnelRows?: AnalyticsFunnelRow[];
  topArtisanStores?: AnalyticsTargetLeaderboardRow[];
  topSupplierStores?: AnalyticsTargetLeaderboardRow[];
  topProfiles?: AnalyticsTargetLeaderboardRow[];
}

const LOCAL_EVENTS_KEY = 'alshams_analytics_events_v1';
const MAX_LOCAL_EVENTS = 1200;
const DEDUP_WINDOW_MS = 25_000;
const recentViewSessionMap = new Map<string, number>();

export function detectTrafficSource(): string {
  if (typeof window === 'undefined') return 'مباشر';
  try {
    const params = new URLSearchParams(window.location.search || '');
    const utm = (params.get('utm_source') || params.get('src') || '').toLowerCase().trim();
    if (utm.includes('wa') || utm.includes('whatsapp')) return 'واتساب';
    if (utm.includes('fb') || utm.includes('facebook')) return 'فيسبوك';
    if (utm.includes('ig') || utm.includes('insta')) return 'إنستجرام';
    if (utm.includes('tiktok') || utm.includes('tt')) return 'تيك توك';
    if (utm.includes('google')) return 'جوجل';
    if (params.get('ref')) return 'رابط إحالة عضو';

    const ref = (document.referrer || '').toLowerCase();
    if (!ref) return 'مباشر';
    if (ref.includes('whatsapp') || ref.includes('wa.me')) return 'واتساب';
    if (ref.includes('facebook') || ref.includes('fb.com') || ref.includes('m.facebook')) return 'فيسبوك';
    if (ref.includes('instagram')) return 'إنستجرام';
    if (ref.includes('tiktok')) return 'تيك توك';
    if (ref.includes('google')) return 'جوجل';
    if (ref.includes(window.location.hostname.toLowerCase())) return 'من داخل المنظومة';
    return 'رابط خارجي';
  } catch {
    return 'مباشر';
  }
}

export function detectDeviceType(): 'mobile' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/android|iphone|ipad|ipod|mobile/i.test(ua) || window.innerWidth < 768) {
    return 'mobile';
  }
  return 'desktop';
}

function resolveCurrentVisitorIdentity(): { name: string; role: string } {
  if (typeof window === 'undefined') return { name: 'زائر مباشر', role: 'visitor' };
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
    refCode: input.refCode?.trim().slice(0, 40),
  };

  writeLocalEvent(ev);

  // إرسال غير معطّل للسحابة (Cloudflare Worker / Express -> Supabase)
  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ev),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

function getDateKey(ts: number): string {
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

export function buildAnalyticsSummaryFromEvents(
  events: AnalyticsEventRecord[],
  options: {
    scope: 'store' | 'supplier_store' | 'profile' | 'admin';
    targetKey?: string;
    days?: number;
  }
): AnalyticsSummaryResponse {
  const days = Math.min(Math.max(Number(options.days || 30), 1), 365);
  const cutoffTs = Date.now() - days * 24 * 60 * 60 * 1000;
  const normalizedTarget = (options.targetKey || '').trim().toLowerCase();

  // تصفية الأحداث حسب النطاق والفترة
  const scoped = events.filter((ev) => {
    if (!ev || typeof ev.ts !== 'number' || ev.ts < cutoffTs) return false;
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

  // تجهيز سلسلة الأيام (آخر N يوم — بحد أقصى 14 عموداً مرئياً بوضوح لو 30 يوم نجمع يوم بيوم أو نعرض آخر 14 يوم)
  const chartDaysCount = Math.min(days, 14);
  const dayBuckets = new Map<string, AnalyticsDailyPoint>();
  for (let i = chartDaysCount - 1; i >= 0; i--) {
    const dk = getDateKey(Date.now() - i * 24 * 60 * 60 * 1000);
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

  const sourceMap = new Map<string, number>();
  const itemMap = new Map<string, AnalyticsTopItem>();

  for (const ev of scoped) {
    const dk = getDateKey(ev.ts);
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

    const src = ev.source || 'مباشر';
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);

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
    .map(([source, count]) => ({
      source,
      count,
      percent: Math.round((count / totalSourceEvents) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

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
    days,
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
}): Promise<AnalyticsSummaryResponse> {
  const localEvents = readLocalEvents();
  let cloudEvents: AnalyticsEventRecord[] = [];

  try {
    const qs = new URLSearchParams({
      scope: options.scope,
      days: String(options.days || 30),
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

  // دمج الأحداث السحابية والمحلية بدون أي تكرار (بواسطة id)
  const mergedMap = new Map<string, AnalyticsEventRecord>();
  for (const ev of cloudEvents) {
    if (ev && ev.id) mergedMap.set(ev.id, ev);
  }
  for (const ev of localEvents) {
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
