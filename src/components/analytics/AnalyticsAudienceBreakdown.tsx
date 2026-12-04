import React from 'react';
import { Globe, Monitor, Share2, Smartphone, Users } from 'lucide-react';
import { AnalyticsSummaryResponse } from '../../services/analyticsTrackingService';

interface AnalyticsAudienceBreakdownProps {
  summary: AnalyticsSummaryResponse | null;
  showDevices?: boolean;
}

const SOURCE_ACCENT_CLASS: Record<string, string> = {
  'جوجل': 'bg-blue-600',
  'فيسبوك': 'bg-indigo-600',
  'تيك توك': 'bg-slate-900 dark:bg-cyan-400',
  'إنستجرام': 'bg-pink-600',
  'واتساب': 'bg-emerald-600',
  'تيليجرام': 'bg-sky-500',
  'يوتيوب': 'bg-red-600',
  'إكس (تويتر)': 'bg-neutral-800 dark:bg-neutral-300',
  'سناب شات': 'bg-amber-400',
  'رابط إحالة عضو': 'bg-violet-600',
  'من داخل المنظومة': 'bg-[#EA580C]',
  'مباشر': 'bg-amber-600',
  'مصادر أخرى': 'bg-slate-500',
};

export const AnalyticsAudienceBreakdown: React.FC<AnalyticsAudienceBreakdownProps> = ({
  summary,
  showDevices = true,
}) => {
  const sources = summary?.sources || [];
  const countries = summary?.countries || [];
  const demo = summary?.demographics;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-right" dir="rtl">
      {/* 1. Traffic Sources & Conversions (Google, Facebook, TikTok, Instagram, WhatsApp, etc.) */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-4 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#EA580C]" />
            <span>مصادر الزيارات والتحويلات</span>
          </h3>
          <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
            جوجل · فيسبوك · تيك توك
          </span>
        </div>

        {sources.length > 0 ? (
          <div className="space-y-3 flex-1">
            {sources.map((src) => {
              const barColor = SOURCE_ACCENT_CLASS[src.source] || 'bg-[#EA580C]';
              return (
                <div key={src.source} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${barColor}`} />
                      <span className="truncate">{src.source}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      {src.count} ({src.percent}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFE9DC] dark:bg-[#132040] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.max(5, src.percent)}%` }}
                    />
                  </div>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                    {src.views} زيارة · {src.clicks} نقرة · {src.conversions} تحويل
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 flex-1">
            ستظهر هنا تلقائياً التحويلات والزيارات القادمة من جوجل، فيسبوك، تيك توك، إنستجرام، واتساب، والمصادر الأخرى فور وصول الزوار.
          </p>
        )}

        {showDevices && (
          <div className="pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E] grid grid-cols-2 gap-2 text-xs font-bold">
            <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] px-3 py-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                <Smartphone className="w-3.5 h-3.5 text-[#EA580C]" />
                موبايل
              </span>
              <span className="font-mono tabular-nums font-black">{summary?.mobilePercent ?? 0}%</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#091124] px-3 py-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                <Monitor className="w-3.5 h-3.5 text-sky-600" />
                كمبيوتر
              </span>
              <span className="font-mono tabular-nums font-black">{summary?.desktopPercent ?? 0}%</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Countries Worldwide (Egypt, Saudi Arabia, Kuwait, UAE, etc.) */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-4 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600" />
            <span>الزيارات والنقرات حسب الدول</span>
          </h3>
          <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
            كل دول العالم
          </span>
        </div>

        {countries.length > 0 ? (
          <div className="space-y-3 flex-1 max-h-80 overflow-y-auto pl-1">
            {countries.map((c) => (
              <div key={c.countryCode} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[#0C1427] dark:text-[#F7F3EA] truncate">
                    <span className="text-sm leading-none">{c.flag}</span>
                    <span className="truncate">{c.countryName}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {c.total} ({c.percent}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#EFE9DC] dark:bg-[#132040] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{ width: `${Math.max(5, c.percent)}%` }}
                  />
                </div>
                <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                  {c.views} زيارة · {c.clicks} نقرة · {c.conversions} تحويل
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 flex-1">
            يتم رصد دولة كل زائر تلقائياً (مصر، السعودية، الكويت، الإمارات، وباقي دول العالم) بمجرد بدء الزيارات.
          </p>
        )}
      </div>

      {/* 3. Real Audience Demographics (Gender × Age Groups) */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-4 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-600" />
            <span>الجمهور (النوع والفئات العمرية)</span>
          </h3>
          {demo && demo.knownTotal > 0 ? (
            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-mono">
              {demo.knownTotal} محدد
            </span>
          ) : null}
        </div>

        {/* Male vs Female Split Summary */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 p-2.5">
            <div className="flex items-center justify-between font-black text-sky-900 dark:text-sky-200">
              <span>ذكور</span>
              <span className="font-mono tabular-nums">{demo?.malePercent ?? 0}%</span>
            </div>
            <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300/80 mt-0.5 font-mono tabular-nums">
              {demo?.maleCount ?? 0} تفاعل
            </p>
          </div>

          <div className="rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-2.5">
            <div className="flex items-center justify-between font-black text-rose-900 dark:text-rose-200">
              <span>إناث</span>
              <span className="font-mono tabular-nums">{demo?.femalePercent ?? 0}%</span>
            </div>
            <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300/80 mt-0.5 font-mono tabular-nums">
              {demo?.femaleCount ?? 0} تفاعل
            </p>
          </div>
        </div>

        {/* Age Brackets Breakdown (Male vs Female per bracket) */}
        <div className="space-y-2.5 flex-1">
          {(demo?.ageGroups || []).map((ag) => (
            <div key={ag.ageGroup} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#0C1427] dark:text-[#F7F3EA]">{ag.labelAr}</span>
                <span className="font-mono tabular-nums text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  ذكور {ag.male} ({ag.malePercent}%) · إناث {ag.female} ({ag.femalePercent}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EFE9DC] dark:bg-[#132040] overflow-hidden flex">
                {ag.male > 0 && (
                  <div
                    className="h-full bg-sky-500"
                    style={{ width: `${Math.max(4, ag.malePercent)}%` }}
                    title={`ذكور: ${ag.male}`}
                  />
                )}
                {ag.female > 0 && (
                  <div
                    className="h-full bg-rose-500"
                    style={{ width: `${Math.max(4, ag.femalePercent)}%` }}
                    title={`إناث: ${ag.female}`}
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed pt-2 border-t border-[#ECE6D9] dark:border-[#1B2B4E]">
          {demo && demo.unknownTotal > 0
            ? `يوجد ${demo.unknownTotal} تفاعل من زوار تصفحوا بدون تسجيل. تمتلئ نسب النوع والعمر تلقائياً من العملاء المسجّلين أو روابط الحملات الإعلانية الموجهة.`
            : 'تمتلئ نسب الذكور والإناث والفئات العمرية تلقائياً من بيانات العملاء المسجّلين أو روابط الحملات الإعلانية الموجهة (ببيانات حقيقية فقط).'}
        </p>
      </div>
    </div>
  );
};
