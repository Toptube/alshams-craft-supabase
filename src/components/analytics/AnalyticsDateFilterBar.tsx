import React from 'react';
import { Calendar, Check, RefreshCw } from 'lucide-react';
import {
  AnalyticsDateFilter,
  AnalyticsDatePreset,
  getLocalDateKey,
} from '../../services/analyticsTrackingService';

interface AnalyticsDateFilterBarProps {
  filter: AnalyticsDateFilter;
  onChange: (next: AnalyticsDateFilter) => void;
  loading?: boolean;
  onRefresh?: () => void;
}

export const AnalyticsDateFilterBar: React.FC<AnalyticsDateFilterBarProps> = ({
  filter,
  onChange,
  loading = false,
  onRefresh,
}) => {
  const todayKey = getLocalDateKey(Date.now());
  const defaultFromKey = getLocalDateKey(Date.now() - 6 * 864e5);

  const selectPreset = (preset: Exclude<AnalyticsDatePreset, 'custom'>) => {
    onChange({ preset });
  };

  const activateCustom = () => {
    onChange({
      preset: 'custom',
      fromDate: filter.fromDate || defaultFromKey,
      toDate: filter.toDate || todayKey,
    });
  };

  const updateCustomDate = (field: 'fromDate' | 'toDate', value: string) => {
    onChange({
      preset: 'custom',
      fromDate: field === 'fromDate' ? value : filter.fromDate || value || defaultFromKey,
      toDate: field === 'toDate' ? value : filter.toDate || value || todayKey,
    });
  };

  const presets: Array<{ id: Exclude<AnalyticsDatePreset, 'custom'>; label: string }> = [
    { id: 'day', label: 'يوم' },
    { id: 'week', label: 'أسبوع' },
    { id: 'month', label: 'شهر' },
  ];

  const isCustomActive = filter.preset === 'custom';

  return (
    <div className="flex flex-wrap items-center gap-2" dir="rtl">
      {/* Quick Presets: يوم / أسبوع / شهر */}
      <div className="inline-flex items-center rounded-xl bg-[#EFE9DC] dark:bg-[#132040] p-1 border border-[#D4CCBC] dark:border-[#22355E] gap-1">
        {presets.map((p) => {
          const active = filter.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1 transition cursor-pointer ${
                active
                  ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] shadow-xs'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0C1427] dark:hover:text-white'
              }`}
            >
              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span>{p.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={activateCustom}
          className={`px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1 transition cursor-pointer ${
            isCustomActive
              ? 'bg-[#EA580C] text-white shadow-xs'
              : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0C1427] dark:hover:text-white'
          }`}
        >
          {isCustomActive ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Calendar className="w-3.5 h-3.5 shrink-0" />}
          <span>من / إلى</span>
        </button>
      </div>

      {/* Custom Date Range Pickers (visible whenever custom filter is chosen or inline compact) */}
      {isCustomActive && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white dark:bg-[#0D162E] border border-[#EA580C]/50 px-2.5 py-1.5 text-xs">
          <label className="inline-flex items-center gap-1.5 font-bold text-[#475569] dark:text-[#CBD5E1]">
            <span>من:</span>
            <input
              type="date"
              dir="ltr"
              max={todayKey}
              value={filter.fromDate || defaultFromKey}
              onChange={(e) => updateCustomDate('fromDate', e.target.value)}
              className="px-2 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-mono text-[11px] font-bold focus:outline-none focus:border-[#EA580C]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-bold text-[#475569] dark:text-[#CBD5E1]">
            <span>إلى:</span>
            <input
              type="date"
              dir="ltr"
              max={todayKey}
              value={filter.toDate || todayKey}
              onChange={(e) => updateCustomDate('toDate', e.target.value)}
              className="px-2 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-mono text-[11px] font-bold focus:outline-none focus:border-[#EA580C]"
            />
          </label>
        </div>
      )}

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="p-2 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-[#0C1427] dark:text-[#F7F3EA] cursor-pointer"
          title="تحديث البيانات"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      )}
    </div>
  );
};
