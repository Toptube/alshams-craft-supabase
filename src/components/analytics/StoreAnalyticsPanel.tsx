import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Eye,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Sparkles,
  TrendingUp,
  Monitor,
  AlertCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsSummaryResponse,
  fetchAnalyticsSummary,
  formatAnalyticsEventLabelAr,
} from '../../services/analyticsTrackingService';
import { buildProductLandingUrl } from '../../lib/appRoutes';

export interface StoreCatalogItemBrief {
  id: string;
  name: string;
  price?: number;
}

interface StoreAnalyticsPanelProps {
  role: 'artisan' | 'supplier';
  storeSlug: string;
  storeTitle: string;
  catalogItems: StoreCatalogItemBrief[];
  onCopyStoreUrl?: () => void;
  onTriggerPostDesigner?: (itemId: string) => void;
}

export const StoreAnalyticsPanel: React.FC<StoreAnalyticsPanelProps> = ({
  role,
  storeSlug,
  storeTitle,
  catalogItems,
  onCopyStoreUrl,
  onTriggerPostDesigner,
}) => {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async (selectedDays: number) => {
    setLoading(true);
    try {
      const res = await fetchAnalyticsSummary({
        scope: role === 'supplier' ? 'supplier_store' : 'store',
        targetKey: storeSlug,
        days: selectedDays,
      });
      setSummary(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(days);
  }, [role, storeSlug, days]);

  // منتجات شغالة (عليها مشاهدات/نقرات) vs منتجات نايمة (محتاجة تنشيط وبوست)
  const inactiveItems = useMemo(() => {
    if (!summary) return [];
    const activeIds = new Set(summary.topItems.map((i) => i.itemId));
    const activeTitles = new Set(summary.topItems.map((i) => i.itemTitle.trim().toLowerCase()));
    return catalogItems
      .filter(
        (item) =>
          !activeIds.has(item.id) && !activeTitles.has((item.name || '').trim().toLowerCase())
      )
      .slice(0, 6);
  }, [summary, catalogItems]);

  const handleCopyProductLink = async (itemId: string) => {
    const url = buildProductLandingUrl(itemId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(itemId);
      window.setTimeout(() => setCopiedId((prev) => (prev === itemId ? null : prev)), 2200);
    } catch {}
  };

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Header & Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#EA580C]" />
            <span>تحليلات أداء {storeTitle || 'متجرك'}</span>
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            تابع الزيارات الحقيقية، نقرات المنتجات والواتساب، وإيه اللي شغال وإيه اللي محتاج تنشيط.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#EFE9DC] dark:bg-[#132040] p-1 border border-[#D4CCBC] dark:border-[#22355E]">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                  days === d
                    ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427]'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0C1427]'
                }`}
              >
                {d === 7 ? '7 أيام' : d === 30 ? '30 يوماً' : '90 يوماً'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadData(days)}
            className="p-2 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-[#0C1427] dark:text-[#F7F3EA] cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'زيارات المتجر',
            value: summary?.totalViews ?? 0,
            sub: `${summary?.mobilePercent ?? 0}% موبايل · ${summary?.desktopPercent ?? 0}% كمبيوتر`,
            icon: Eye,
          },
          {
            label: 'نقرات المنتجات والتفاعل',
            value: summary?.totalClicks ?? 0,
            sub: `${summary?.shares ?? 0} مرة مشاركة رابط`,
            icon: MousePointerClick,
          },
          {
            label: 'نقرات الواتساب والطلبات',
            value: (summary?.whatsappClicks ?? 0) + (summary?.ordersOrSignups ?? 0),
            sub: `${summary?.whatsappClicks ?? 0} واتساب · ${summary?.ordersOrSignups ?? 0} طلب مؤكد`,
            icon: MessageCircle,
          },
          {
            label: 'معدل التحويل والتواصل',
            value: `${summary?.conversionRate ?? 0}%`,
            sub: 'نسبة الزوار اللي تواصلوا أو طلبوا',
            icon: TrendingUp,
          },
        ].map((kpi) => {
          const IconComp = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                <span>{kpi.label}</span>
                <IconComp className="w-4 h-4 text-[#EA580C]" />
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-[#0C1427] dark:text-[#F7F3EA]">
                {typeof kpi.value === 'number' ? kpi.value.toLocaleString('ar-EG') : kpi.value}
              </div>
              <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                {kpi.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* Interactive Recharts Trend Area Chart */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
            حركة الزيارات والنقرات اليومية (آخر {Math.min(days, 14)} يوم)
          </h3>
          <div className="flex items-center gap-4 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#EA580C]">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#EA580C]" />
              الزيارات
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
              النقرات والتفاعل
            </span>
          </div>
        </div>

        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={summary?.dailySeries || []}>
              <defs>
                <linearGradient id="storeViewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EA580C" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#EA580C" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="storeClicksGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" opacity={0.18} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} width={32} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1427',
                  borderColor: '#22355E',
                  borderRadius: '12px',
                  color: '#F7F3EA',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="views"
                name="الزيارات"
                stroke="#EA580C"
                strokeWidth={2.5}
                fill="url(#storeViewsGrad)"
              />
              <Area
                type="monotone"
                dataKey="clicks"
                name="النقرات"
                stroke="#10B981"
                strokeWidth={2.5}
                fill="url(#storeClicksGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Split Row: What's Working (Top Products) vs Needs Boost (Zero-Click Products) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Engaging Products */}
        <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              <span>المنتجات الأكثر إقبالاً وتفاعلاً</span>
            </h3>
            <span className="text-[11px] font-bold text-[#64748B]">شغّال بقوة</span>
          </div>

          {summary && summary.topItems.length > 0 ? (
            <div className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E]">
              {summary.topItems.slice(0, 6).map((item, idx) => (
                <div key={item.itemId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-mono font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                        {item.itemTitle}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                        {item.views} مشاهدة · {item.whatsappClicks} واتساب · {item.orders} طلب
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyProductLink(item.itemId)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition ${
                      copiedId === item.itemId
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                    }`}
                  >
                    {copiedId === item.itemId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === item.itemId ? 'نُسخ' : 'الرابط'}</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                لسه مفيش نقرات مسجّلة على منتجاتك في الفترة دي — شارك رابط متجرك الآن وراقب الإقبال لحظة بلحظة!
              </p>
              {onCopyStoreUrl && (
                <button
                  type="button"
                  onClick={onCopyStoreUrl}
                  className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-black cursor-pointer"
                >
                  نسخ رابط المتجر للمشاركة
                </button>
              )}
            </div>
          )}
        </div>

        {/* Inactive / Low-Interaction Products needing promotion */}
        <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#EA580C]" />
              <span>منتجات محتاجة تنشيط (بدون نقرات)</span>
            </h3>
            <span className="text-[11px] font-bold text-[#C2410C] dark:text-[#FBBF24]">
              فرصة مبيعات
            </span>
          </div>

          {inactiveItems.length > 0 ? (
            <div className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E]">
              {inactiveItems.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      لم تحصل على نقرات بعد — صمّم لها بوست أو شارك رابطها بصورتها
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onTriggerPostDesigner && (
                      <button
                        type="button"
                        onClick={() => onTriggerPostDesigner(item.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>صمّم بوست</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyProductLink(item.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-black cursor-pointer"
                    >
                      {copiedId === item.id ? 'نُسخ ✓' : 'رابط'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs font-bold text-emerald-700 dark:text-emerald-400">
              ممتاز! كل منتجاتك النشطة عليها حركة أو لسه بتجهّز أول منتجات في الكتالوج.
            </p>
          )}
        </div>
      </div>

      {/* Traffic Sources + Devices + Recent Live Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-4">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
            مصادر الزيارات والأجهزة
          </h3>

          {summary && summary.sources.length > 0 ? (
            <div className="space-y-2.5">
              {summary.sources.map((src) => (
                <div key={src.source} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#0C1427] dark:text-[#F7F3EA]">{src.source}</span>
                    <span className="font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {src.count} ({src.percent}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFE9DC] dark:bg-[#132040] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EA580C]"
                      style={{ width: `${Math.max(6, src.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              سيظهر هنا توزيع الزوار من واتساب، فيسبوك، إنستجرام، وسوق الشمساوية فور بدء الزيارات.
            </p>
          )}

          <div className="pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E] grid grid-cols-2 gap-2.5 text-xs font-bold">
            <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] p-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                <Smartphone className="w-4 h-4 text-[#EA580C]" />
                موبايل
              </span>
              <span className="font-mono tabular-nums font-black">{summary?.mobilePercent ?? 0}%</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] p-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                <Monitor className="w-4 h-4 text-sky-600" />
                كمبيوتر
              </span>
              <span className="font-mono tabular-nums font-black">{summary?.desktopPercent ?? 0}%</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
            سجل آخر الزيارات والتفاعلات الحية
          </h3>

          {summary && summary.recentFeed.length > 0 ? (
            <div className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E] max-h-64 overflow-y-auto">
              {summary.recentFeed.slice(0, 12).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      {ev.visitorName || 'زائر مباشر'} — {formatAnalyticsEventLabelAr(ev.eventType)}
                      {ev.itemTitle ? ` (${ev.itemTitle})` : ''}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      المصدر: {ev.source} · {ev.device === 'mobile' ? 'موبايل' : 'كمبيوتر'}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {new Date(ev.ts).toLocaleDateString('ar-EG', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
              أي زيارة أو نقرة على متجرك أو منتجاتك ستظهر هنا فوراً بالاسم والمصدر والوقت.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
