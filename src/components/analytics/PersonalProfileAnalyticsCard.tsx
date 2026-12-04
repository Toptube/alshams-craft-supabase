import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Eye,
  MousePointerClick,
  Phone,
  RefreshCw,
  Share2,
  UserCheck,
} from 'lucide-react';
import {
  AnalyticsDateFilter,
  AnalyticsSummaryResponse,
  fetchAnalyticsSummary,
  formatAnalyticsEventLabelAr,
  resolveCountryMeta,
} from '../../services/analyticsTrackingService';
import { AnalyticsDateFilterBar } from './AnalyticsDateFilterBar';
import { AnalyticsAudienceBreakdown } from './AnalyticsAudienceBreakdown';

interface PersonalProfileAnalyticsCardProps {
  memberId: string;
}

export const PersonalProfileAnalyticsCard: React.FC<PersonalProfileAnalyticsCardProps> = ({
  memberId,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dateFilter, setDateFilter] = useState<AnalyticsDateFilter>({ preset: 'month' });
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);

  const loadStats = async (activeFilter: AnalyticsDateFilter) => {
    if (!memberId) return;
    setLoading(true);
    try {
      const res = await fetchAnalyticsSummary({
        scope: 'profile',
        targetKey: memberId,
        preset: activeFilter.preset,
        fromDate: activeFilter.fromDate,
        toDate: activeFilter.toDate,
      });
      setSummary(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats(dateFilter);
  }, [memberId, dateFilter.preset, dateFilter.fromDate, dateFilter.toDate]);

  const topWork = summary?.topItems?.[0];

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] overflow-hidden text-right"
    >
      {/* Compact Header Strip */}
      <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-3 text-right cursor-pointer min-w-0 flex-1"
        >
          <div className="w-9 h-9 rounded-xl bg-[#EA580C]/10 text-[#EA580C] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
              تحليلات صفحتك الشخصية (من زارك وتفاعل مع أعمالك)
            </h3>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              <span>{summary?.totalViews ?? 0} مشاهدة</span>
              <span aria-hidden="true">·</span>
              <span>{summary?.totalClicks ?? 0} نقرة وتفاعل</span>
              <span aria-hidden="true">·</span>
              <span>{summary?.shares ?? 0} مشاركة</span>
              {topWork && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#C2410C] dark:text-[#FBBF24] truncate max-w-[200px]">
                    الأكثر تفاعلاً: {topWork.itemTitle}
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadStats(dateFilter)}
            className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
            title="تحديث التحليلات"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{expanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              الفترة الزمنية:
            </span>
            <AnalyticsDateFilterBar
              filter={dateFilter}
              onChange={setDateFilter}
              loading={loading}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'مشاهدات الصفحة', val: summary?.totalViews ?? 0, icon: Eye },
              { label: 'إجمالي النقرات', val: summary?.totalClicks ?? 0, icon: MousePointerClick },
              { label: 'نقرات التواصل/المتجر', val: summary?.recentFeed.filter((e) => e.eventType === 'profile_contact_click').length ?? 0, icon: Phone },
              { label: 'مرات المشاركة', val: summary?.shares ?? 0, icon: Share2 },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div
                  key={k.label}
                  className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#E5DEC9] dark:border-[#1E2E52] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    <span>{k.label}</span>
                    <Icon className="w-3.5 h-3.5 text-[#EA580C]" />
                  </div>
                  <div className="text-lg font-black font-mono tabular-nums text-[#0C1427] dark:text-[#F7F3EA]">
                    {k.val.toLocaleString('ar-EG')}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Top Interacted Showcase Works */}
          {summary && summary.topItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                أكثر الأعمال والأقسام تفاعلاً في صفحتك
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {summary.topItems.slice(0, 4).map((it) => (
                  <div
                    key={it.itemId}
                    className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#E5DEC9] dark:border-[#1E2E52] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      {it.itemTitle}
                    </span>
                    <span className="font-mono font-black text-[#EA580C] shrink-0">
                      {it.clicks + it.views} نقرة
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <AnalyticsAudienceBreakdown summary={summary} showDevices={false} />

          {/* Who Visited & What They Clicked */}
          <div className="space-y-2">
            <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>مين دخل وشاف صفحتك وتفاعل مع إيه؟</span>
            </h4>

            {summary && summary.recentFeed.length > 0 ? (
              <div className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E] max-h-56 overflow-y-auto rounded-xl border border-[#E5DEC9] dark:border-[#1E2E52] px-3">
                {summary.recentFeed.slice(0, 12).map((ev) => {
                  const cMeta = resolveCountryMeta(ev.countryCode, ev.countryName);
                  return (
                    <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                          {ev.visitorName || 'زائر مباشر'}
                          {ev.visitorRole && ev.visitorRole !== 'زائر' ? ` (${ev.visitorRole})` : ''}
                          {' — '}
                          {formatAnalyticsEventLabelAr(ev.eventType)}
                          {ev.itemTitle ? `: ${ev.itemTitle}` : ''}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          من: {ev.source} · {cMeta.flag} {cMeta.name} ·{' '}
                          {ev.device === 'mobile' ? 'موبايل' : 'كمبيوتر'}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-[#64748B] shrink-0">
                        {new Date(ev.ts).toLocaleDateString('ar-EG', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-3">
                شارك رابط صفحتك الشخصية مع الفنانين والموردين والعملاء، وأي زيارة أو نقرة على أعمالك هتظهر هنا فوراً بالاسم والمصدر!
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
