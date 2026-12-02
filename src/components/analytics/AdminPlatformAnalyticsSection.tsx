import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Link2,
  MousePointerClick,
  RefreshCw,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsSummaryResponse,
  fetchAnalyticsSummary,
} from '../../services/analyticsTrackingService';
import { getPublicAppOrigin } from '../../lib/runtimeConfig';

export const AdminPlatformAnalyticsSection: React.FC = () => {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'standalone' | 'artisan' | 'supplier'>('all');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const loadAdminStats = async (d: number) => {
    setLoading(true);
    try {
      const res = await fetchAnalyticsSummary({ scope: 'admin', days: d });
      setSummary(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminStats(days);
  }, [days]);

  const filteredFunnels = useMemo(() => {
    const rows = summary?.funnelRows || [];
    if (categoryFilter === 'all') return rows;
    return rows.filter((r) => r.category === categoryFilter);
  }, [summary?.funnelRows, categoryFilter]);

  const topConvertingFunnel = useMemo(() => {
    const active = (summary?.funnelRows || []).filter((r) => r.views > 0 || r.ctaClicks > 0 || r.signups > 0);
    return active[0] || null;
  }, [summary?.funnelRows]);

  const funnelChartData = useMemo(() => {
    return (summary?.funnelRows || [])
      .slice(0, 8)
      .map((r) => ({
        name: r.labelAr.replace(/^(فنان|مورد):\s*/, '').slice(0, 18),
        زيارات: r.views,
        نقرات: r.ctaClicks,
        تسجيلات: r.signups,
      }));
  }, [summary?.funnelRows]);

  const handleCopyFullUrl = async (path: string) => {
    const origin = getPublicAppOrigin().replace(/\/+$/, '');
    const full = `${origin}${path.startsWith('/') ? path : `/${path}`}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath((prev) => (prev === path ? null : prev)), 2200);
    } catch {}
  };

  return (
    <section dir="rtl" className="space-y-5 text-right">
      {/* Section Header */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <Link2 className="w-5 h-5 text-[#EA580C]" />
            <span>رادار السوبر أدمن: تحليلات الروابط والحملات والإقبال على المتاجر والباقات</span>
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            اعرف بدقة أنهي رابط باقة بيجيب أعلى تحويل لإعلاناتك، وأنهي متاجر وفنانين وموردين عليهم أعلى إقبال.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#EFE9DC] dark:bg-[#132040] p-1 border border-[#D4CCBC] dark:border-[#22355E]">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                  days === d
                    ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427]'
                    : 'text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                {d} يوم
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAdminStats(days)}
            className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] cursor-pointer"
            title="تحديث التحليلات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Top Executive KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'إجمالي الزيارات (كل الروابط والمتاجر)', value: summary?.totalViews ?? 0, icon: Eye },
          { label: 'إجمالي النقرات والتفاعلات', value: summary?.totalClicks ?? 0, icon: MousePointerClick },
          { label: 'التحويلات (طلبات + تسجيلات)', value: summary?.ordersOrSignups ?? 0, icon: Users },
          { label: 'معدل التحويل العام', value: `${summary?.conversionRate ?? 0}%`, icon: TrendingUp },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                <span className="truncate">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[#EA580C] shrink-0" />
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-[#0C1427] dark:text-[#F7F3EA]">
                {typeof kpi.value === 'number' ? kpi.value.toLocaleString('ar-EG') : kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Smart Ad Budget Recommendation Strip */}
      {topConvertingFunnel && (
        <div className="rounded-2xl bg-[#0C1427] text-[#F7F3EA] border border-[#22355E] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[11px] font-black text-[#FBBF24]">
              توصية توجيه الإعلانات الآن
            </span>
            <p className="text-xs sm:text-sm font-black">
              الأعلى إقبالاً حالياً: «{topConvertingFunnel.labelAr}» ({topConvertingFunnel.views} زيارة ·{' '}
              {topConvertingFunnel.ctaClicks} نقرة بدء · {topConvertingFunnel.signups} تسجيل)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyFullUrl(topConvertingFunnel.path)}
            className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPath === topConvertingFunnel.path ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPath === topConvertingFunnel.path ? 'تم النسخ' : 'نسخ رابط الأعلى تحويلاً'}</span>
          </button>
        </div>
      )}

      {/* Campaign & Funnel Links Performance Table + Bar Chart */}
      <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
            تحليلات أداء روابط الباقات والصفحات المستقلة ({filteredFunnels.length} رابط)
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'standalone', label: 'الجذب والأسواق' },
                { id: 'artisan', label: 'باقات الفنانين' },
                { id: 'supplier', label: 'باقات الموردين' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition ${
                  categoryFilter === f.id
                    ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] border-transparent'
                    : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Visual Comparison Chart of Top 8 Links */}
        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={funnelChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" opacity={0.18} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} width={30} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1427',
                  borderColor: '#22355E',
                  borderRadius: '12px',
                  color: '#F7F3EA',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="زيارات" fill="#EA580C" radius={[6, 6, 0, 0]} />
              <Bar dataKey="نقرات" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="تسجيلات" fill="#10B981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Crisp Ranked Links Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E5DEC9] dark:border-[#1E2E52] text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 px-2 font-black">الباقة / الصفحة</th>
                <th className="py-2.5 px-2 font-black">الرابط</th>
                <th className="py-2.5 px-2 font-black text-center">الزيارات</th>
                <th className="py-2.5 px-2 font-black text-center">نقرات ابدأ</th>
                <th className="py-2.5 px-2 font-black text-center">التسجيلات</th>
                <th className="py-2.5 px-2 font-black text-center">التحويل %</th>
                <th className="py-2.5 px-2 font-black">أعلى مصدر</th>
                <th className="py-2.5 px-2 font-black text-left">نسخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E]">
              {filteredFunnels.map((row) => (
                <tr key={row.funnelKey} className="hover:bg-[#FAF7F0] dark:hover:bg-[#132040]/50">
                  <td className="py-2.5 px-2 font-black text-[#0C1427] dark:text-[#F7F3EA] whitespace-nowrap">
                    {row.labelAr}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]" dir="ltr">
                    {row.path}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono font-black tabular-nums">
                    {row.views}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono font-bold tabular-nums text-[#C2410C] dark:text-[#FBBF24]">
                    {row.ctaClicks}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                    {row.signups}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono font-bold tabular-nums">
                    {row.conversionRate}%
                  </td>
                  <td className="py-2.5 px-2 font-bold text-[#475569] dark:text-[#CBD5E1]">
                    {row.topSource}
                  </td>
                  <td className="py-2.5 px-2 text-left">
                    <button
                      type="button"
                      onClick={() => void handleCopyFullUrl(row.path)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                        copiedPath === row.path
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                      }`}
                    >
                      {copiedPath === row.path ? 'نُسخ ✓' : 'نسخ'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leaderboards: Top Artisan Stores + Top Supplier Stores + Top Personal Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          {
            title: 'أكثر متاجر الفنانين إقبالاً',
            icon: Store,
            rows: summary?.topArtisanStores || [],
            emptyText: 'ستظهر هنا المتاجر الأعلى زيارة وتفاعلاً فور استقبال الزوار.',
          },
          {
            title: 'أكثر متاجر الموردين إقبالاً',
            icon: Truck,
            rows: summary?.topSupplierStores || [],
            emptyText: 'ستظهر هنا متاجر الموردين الأعلى إقبالاً من الورش.',
          },
          {
            title: 'أكثر الصفحات الشخصية مشاهدة',
            icon: UserCheck,
            rows: summary?.topProfiles || [],
            emptyText: 'ستظهر هنا الصفحات الشخصية الأعلى زيارة وتفاعلاً.',
          },
        ].map((board) => {
          const Icon = board.icon;
          return (
            <div
              key={board.title}
              className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 space-y-3"
            >
              <h3 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
                <Icon className="w-4 h-4 text-[#EA580C]" />
                <span>{board.title}</span>
              </h3>

              {board.rows.length > 0 ? (
                <div className="divide-y divide-[#ECE6D9] dark:divide-[#1B2B4E]">
                  {board.rows.slice(0, 6).map((row, idx) => (
                    <div key={row.targetKey} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-[#FAF7F0] dark:bg-[#132040] font-mono font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                          {row.targetLabel}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] shrink-0 tabular-nums">
                        {row.views} زيارة · {row.clicks + row.whatsappClicks} نقرة
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">{board.emptyText}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
