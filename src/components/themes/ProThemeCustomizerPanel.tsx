import React, { useEffect } from 'react';
import {
  Palette,
  Type,
  LayoutGrid,
  RotateCcw,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import {
  StoreThemeOverrides,
  StorefrontCardLayout,
  StorefrontCategoryLayout,
  StorefrontHeroLayout,
  StorefrontThemeSpec,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { TYGOS_FONT_OPTIONS } from '../../data/tygosThemes64';
import { ensureThemeFontsLoaded } from '../../lib/themeFonts';
import { PickrColorControl } from './PickrColorControl';

interface ProThemeCustomizerPanelProps {
  themeId: string;
  overrides?: StoreThemeOverrides;
  onChange: (nextOverrides: StoreThemeOverrides | undefined) => void;
  compact?: boolean;
  title?: string;
}

const HERO_LAYOUT_OPTIONS: Array<{ id: StorefrontHeroLayout; label: string }> = [
  { id: 'editorial_split', label: 'تحريري منقسم' },
  { id: 'arch_crest', label: 'أقواس ملكية' },
  { id: 'bento_mosaic', label: 'شبكة بنتو' },
  { id: 'centered_maison', label: 'متمركز فاخر' },
  { id: 'gallery_magazine', label: 'مجلة جاليري' },
  { id: 'cinema_carousel', label: 'شريط سينمائي' },
  { id: 'pop_kinetic', label: 'بولارويد تفاعلي' },
  { id: 'swiss_minimal', label: 'مينيمال نقي' },
];

const CARD_LAYOUT_OPTIONS: Array<{ id: StorefrontCardLayout; label: string }> = [
  { id: 'classic', label: 'بطاقة متوازنة' },
  { id: 'arch_dome', label: 'إطار مقوّس' },
  { id: 'bento_featured', label: 'بنتو + منتج بارز' },
  { id: 'horizontal_split', label: 'عرض أفقي جانبي' },
  { id: 'editorial_tall', label: 'طولي فني (مجلة)' },
  { id: 'polaroid_pop', label: 'بولارويد بظل هندسي' },
];

const CATEGORY_LAYOUT_OPTIONS: Array<{ id: StorefrontCategoryLayout; label: string }> = [
  { id: 'buttons', label: 'أزرار نظيفة' },
  { id: 'circular_medallions', label: 'دوائر وميداليات' },
  { id: 'floating_glass', label: 'زجاجي عائم' },
  { id: 'brutalist_tabs', label: 'تبويبات جريئة' },
];

const RADIUS_OPTIONS: Array<{ id: NonNullable<StoreThemeOverrides['cardRadius']>; label: string }> = [
  { id: 'none', label: 'حاد' },
  { id: 'sm', label: 'خفيف' },
  { id: 'md', label: 'متوسط' },
  { id: 'lg', label: 'ناعم' },
  { id: 'xl', label: 'مستدير' },
  { id: 'arch', label: 'قوس' },
];

const CARD_STYLE_OPTIONS: Array<{ id: NonNullable<StoreThemeOverrides['cardStyle']>; label: string }> = [
  { id: 'bordered', label: 'حدود واضحة' },
  { id: 'elevated', label: 'ظل ناعم' },
  { id: 'minimal', label: 'مينيمال' },
  { id: 'glass', label: 'زجاجي' },
  { id: 'polaroid', label: 'بولارويد' },
];

export const ProThemeCustomizerPanel: React.FC<ProThemeCustomizerPanelProps> = ({
  themeId,
  overrides,
  onChange,
  compact = false,
  title = 'استوديو تخصيص الألوان والخطوط والهندسة (التحكم الاحترافي)',
}) => {
  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const resolved: StorefrontThemeSpec = resolveStorefrontTheme(themeId, overrides);
  const current = overrides || {};
  const hasAnyOverride = Object.keys(current).some(
    (k) => (current as any)[k] !== undefined && (current as any)[k] !== ''
  );

  const patch = (partial: Partial<StoreThemeOverrides>) => {
    onChange({
      ...current,
      ...partial,
    });
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] ${
        compact ? 'p-3 space-y-3' : 'p-4 space-y-4'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#D4CCBC]/70 dark:border-[#22355E]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#EA580C]/15 text-[#EA580C] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
              {title}
            </h4>
            <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              عدّل أي لون أو خط أو شكل بطاقة فوق سمة «{resolved.nameAr}» مع معاينة فورية
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mode Toggle: Auto / Light / Dark */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
            {(
              [
                { id: 'auto', label: 'أصل السمة', icon: null },
                { id: 'light', label: 'فاتح', icon: Sun },
                { id: 'dark', label: 'داكن', icon: Moon },
              ] as const
            ).map((opt) => {
              const active = (current.mode || 'auto') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    patch({
                      mode: opt.id,
                      pageBg: undefined,
                      surfaceBg: undefined,
                      inkColor: undefined,
                      borderColor: undefined,
                    })
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition cursor-pointer ${
                    active
                      ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {opt.icon && React.createElement(opt.icon, { className: 'w-3 h-3' })}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {hasAnyOverride && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer hover:bg-rose-100"
              title="استعادة ألوان وتصميم السمة الأصلية"
            >
              <RotateCcw className="w-3 h-3" />
              <span>استعادة الأصل</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Studio Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Interactive Color Pickers (Pickr) */}
        <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-1">
          <div className="flex items-center gap-1.5 pb-1.5 mb-1 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
            <Palette className="w-3.5 h-3.5 text-[#EA580C]" />
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">لوحة الألوان الدقيقة</span>
          </div>
          <PickrColorControl
            label="خلفية الصفحة"
            value={resolved.pageBg}
            onChange={(hex) => patch({ pageBg: hex })}
          />
          <PickrColorControl
            label="خلفية البطاقات"
            value={resolved.surfaceBg}
            onChange={(hex) => patch({ surfaceBg: hex })}
          />
          <PickrColorControl
            label="اللون المميز والأزرار"
            value={resolved.accentBg}
            onChange={(hex) => patch({ accentBg: hex })}
          />
          <PickrColorControl
            label="لون النصوص والعناوين"
            value={resolved.inkColor}
            onChange={(hex) => patch({ inkColor: hex })}
          />
          <PickrColorControl
            label="لون الحدود والإطارات"
            value={resolved.borderColor}
            onChange={(hex) => patch({ borderColor: hex })}
          />
        </div>

        {/* 2. Typography Controls */}
        <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-3">
          <div className="flex items-center gap-1.5 pb-1.5 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
            <Type className="w-3.5 h-3.5 text-[#EA580C]" />
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">الخطوط والهوية الكتابية</span>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] block">
              خط العناوين الرئيسية
            </label>
            <select
              value={resolved.displayFont || 'Cairo'}
              onChange={(e) => patch({ displayFont: e.target.value })}
              className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
            >
              {TYGOS_FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.group})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] block">
              خط النصوص والوصف
            </label>
            <select
              value={resolved.bodyFont || 'Cairo'}
              onChange={(e) => patch({ bodyFont: e.target.value })}
              className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
            >
              {TYGOS_FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.group})
                </option>
              ))}
            </select>
          </div>

          {/* Live Typography Preview Swatch */}
          <div
            className="rounded-xl p-3 border text-center space-y-1"
            style={{
              backgroundColor: resolved.pageBg,
              borderColor: resolved.borderColor,
              color: resolved.inkColor,
            }}
          >
            <p
              className="text-sm font-black truncate"
              style={{ fontFamily: `'${resolved.displayFont || 'Cairo'}', 'Cairo', sans-serif` }}
            >
              منظومة الشمساوية للحرف اليدوية
            </p>
            <p
              className="text-[11px] truncate"
              style={{
                color: resolved.mutedColor,
                fontFamily: `'${resolved.bodyFont || 'Cairo'}', 'Cairo', sans-serif`,
              }}
            >
              قطع فنية مصنوعة بإتقان وجودة عالية
            </p>
          </div>
        </div>

        {/* 3. Architecture & Geometry Controls */}
        <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 pb-1.5 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
            <LayoutGrid className="w-3.5 h-3.5 text-[#EA580C]" />
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">الهندسة وتصميم البطاقات</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                تخطيط الغلاف (Hero)
              </label>
              <select
                value={resolved.heroLayout}
                onChange={(e) => patch({ heroLayout: e.target.value as StorefrontHeroLayout })}
                className="w-full px-2 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                {HERO_LAYOUT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                شكل بطاقة المنتج
              </label>
              <select
                value={resolved.cardLayout}
                onChange={(e) => patch({ cardLayout: e.target.value as StorefrontCardLayout })}
                className="w-full px-2 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                {CARD_LAYOUT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                شكل شريط الأقسام
              </label>
              <select
                value={resolved.categoryLayout}
                onChange={(e) =>
                  patch({ categoryLayout: e.target.value as StorefrontCategoryLayout })
                }
                className="w-full px-2 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                {CATEGORY_LAYOUT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                نسبة صور المنتجات
              </label>
              <select
                value={resolved.imageAspect || 'landscape'}
                onChange={(e) =>
                  patch({
                    imageAspect: e.target.value as NonNullable<StoreThemeOverrides['imageAspect']>,
                  })
                }
                className="w-full px-2 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                <option value="landscape">عريض (4:3)</option>
                <option value="square">مربع (1:1)</option>
                <option value="portrait">طولي فني (4:5)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
              استدارة الزوايا
            </label>
            <div className="grid grid-cols-3 gap-1">
              {RADIUS_OPTIONS.map((opt) => {
                const active = current.cardRadius === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patch({ cardRadius: opt.id })}
                    className={`py-1 px-1.5 rounded-lg text-[10px] font-black border transition cursor-pointer ${
                      active
                        ? 'bg-[#EA580C] text-white border-[#EA580C]'
                        : 'bg-white dark:bg-[#0D162E] text-[#334155] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
              نمط البطاقة
            </label>
            <div className="flex flex-wrap gap-1">
              {CARD_STYLE_OPTIONS.map((opt) => {
                const active = (current.cardStyle || resolved.cardStyle) === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patch({ cardStyle: opt.id })}
                    className={`py-1 px-2 rounded-lg text-[10px] font-black border transition cursor-pointer ${
                      active
                        ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                        : 'bg-white dark:bg-[#0D162E] text-[#334155] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
