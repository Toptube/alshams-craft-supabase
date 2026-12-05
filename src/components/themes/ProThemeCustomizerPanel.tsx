import React, { useEffect, useMemo, useState } from 'react';
import {
  Palette,
  Type,
  LayoutGrid,
  RotateCcw,
  Sun,
  Moon,
  Sparkles,
  Search,
  Check,
  Wand2,
  Gift,
  Eye,
  Layers,
} from 'lucide-react';
import {
  StoreThemeOverrides,
  StorefrontCardLayout,
  StorefrontCategoryLayout,
  StorefrontHeroLayout,
  StorefrontThemeSpec,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import {
  ARABIC_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  FONT_WEIGHT_OPTIONS,
  TYPOGRAPHY_PERSONAS,
  buildThemeFontFamily,
  ensureThemeFontsLoaded,
} from '../../lib/themeFonts';
import {
  CURATED_50_PALETTES,
  paletteToStoreThemeOverrides,
} from '../../lib/colorPalettesLibrary';
import { PickrColorControl } from './PickrColorControl';
import {
  WelcomeOfferMotion,
  WelcomeOfferPopupConfig,
  WelcomeOfferPopupModal,
} from '../common/WelcomeOfferPopupModal';

interface ProThemeCustomizerPanelProps {
  themeId: string;
  overrides?: StoreThemeOverrides;
  onChange: (nextOverrides: StoreThemeOverrides | undefined) => void;
  compact?: boolean;
  title?: string;
  hideWelcomeOffer?: boolean;
  hideArchitecture?: boolean;
}

type StudioTabId = 'colors' | 'typography' | 'architecture' | 'offer';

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

const DEFAULT_WELCOME_OFFER: WelcomeOfferPopupConfig = {
  enabled: false,
  badge: 'عرض ترحيبي خاص لزوار الرابط',
  headline: 'خصم ترحيبي 15% على أول طلب من متجرنا!',
  description: 'أهلاً بك! يسعدنا زيارتك — انسخ كود الخصم واستفد منه فوراً عند الطلب.',
  rewardHighlight: 'خصم 15% فوري',
  couponCode: 'WELCOME15',
  ctaLabel: 'استفد من العرض الآن',
  ctaAction: 'scroll_products',
  motion: 'slide-rtl',
  showTopBar: false,
  topBarBehavior: 'hide_after_close',
};

export const ProThemeCustomizerPanel: React.FC<ProThemeCustomizerPanelProps> = ({
  themeId,
  overrides,
  onChange,
  compact = false,
  title = 'استوديو الألوان والخطوط والحركة والعروض (تحكم احترافي شامل)',
  hideWelcomeOffer = false,
  hideArchitecture = false,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTabId>('colors');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [paletteToneFilter, setPaletteToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [showTestOfferModal, setShowTestOfferModal] = useState(false);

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

  const welcomeOffer: WelcomeOfferPopupConfig = {
    ...DEFAULT_WELCOME_OFFER,
    ...(current.welcomeOfferPopup || {}),
  };

  const patchOffer = (partial: Partial<WelcomeOfferPopupConfig>) => {
    patch({
      welcomeOfferPopup: {
        ...welcomeOffer,
        ...partial,
      },
    });
  };

  const filteredPalettes = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return CURATED_50_PALETTES.filter((p) => {
      if (paletteToneFilter === 'light' && p.isDark) return false;
      if (paletteToneFilter === 'dark' && !p.isDark) return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [paletteSearch, paletteToneFilter]);

  const tabs: Array<{ id: StudioTabId; label: string; icon: React.ReactNode }> = [
    { id: 'colors', label: 'الألوان (50 لوحة)', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'typography', label: 'الخطوط والأحجام', icon: <Type className="w-3.5 h-3.5" /> },
    ...(!hideArchitecture
      ? [{ id: 'architecture' as const, label: 'الهندسة و 3D والغلاف', icon: <Wand2 className="w-3.5 h-3.5" /> }]
      : []),
    ...(!hideWelcomeOffer
      ? [{ id: 'offer' as const, label: 'العرض الترحيبي (QR)', icon: <Gift className="w-3.5 h-3.5" /> }]
      : []),
  ];

  const headingFontStack = buildThemeFontFamily(
    resolved.displayFont || 'Cairo',
    resolved.enDisplayFont || 'Plus Jakarta Sans'
  );
  const bodyFontStack = buildThemeFontFamily(
    resolved.bodyFont || 'Cairo',
    resolved.enBodyFont || 'DM Sans'
  );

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
              تخصيص شامل فوق «{resolved.nameAr}» — ألوان، خطوط عربية وإنجليزية، حركة 3D، وعرض ترحيبي
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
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
                      paletteId: undefined,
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

      {/* Studio Tabs */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 p-1 rounded-xl bg-[#EFE9DC]/80 dark:bg-[#132040] border border-[#D4CCBC]/70 dark:border-[#22355E]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-2 px-2.5 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-white/60 dark:hover:bg-[#0D162E]/60'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COLORS + 50 CURATED PALETTES */}
      {activeTab === 'colors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Curated 50 Palettes Gallery */}
          <div className="lg:col-span-8 rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#EA580C]" />
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  مكتبة الألوان المتناسقة (50 لوحة جاهزة بضغطة واحدة)
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(['all', 'light', 'dark'] as const).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => setPaletteToneFilter(tone)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer transition ${
                      paletteToneFilter === tone
                        ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                        : 'bg-white/80 dark:bg-[#0D162E] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {tone === 'all' ? 'الكل (50)' : tone === 'light' ? 'فاتحة' : 'داكنة'}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="ابحث باسم اللوحة (مثلاً: ذهب، زمرد، تيراكوتا، ليل، كافور)..."
                className="w-full pr-8 pl-3 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-0.5 overscroll-contain">
              {filteredPalettes.map((pal) => {
                const isSelected = current.paletteId === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      patch({
                        paletteId: pal.id,
                        ...paletteToStoreThemeOverrides(pal),
                      })
                    }
                    className={`p-2 rounded-xl border text-right transition cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'border-[#EA580C] ring-2 ring-[#EA580C]/30 bg-white dark:bg-[#0D162E]'
                        : 'border-[#D4CCBC]/80 dark:border-[#22355E] bg-white/80 dark:bg-[#0D162E]/70 hover:border-[#EA580C]'
                    }`}
                  >
                    <div className="flex items-center gap-0.5 h-5 w-full rounded-md overflow-hidden border border-black/10">
                      {pal.colors.map((hex, i) => (
                        <span key={i} className="flex-1 h-full" style={{ backgroundColor: hex }} />
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                        {pal.nameAr}
                      </span>
                      {isSelected && <Check className="w-3 h-3 text-[#EA580C] shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fine Pickr Color Pickers */}
          <div className="lg:col-span-4 rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-1">
            <div className="flex items-center gap-1.5 pb-1.5 mb-1 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
              <Palette className="w-3.5 h-3.5 text-[#EA580C]" />
              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">ضبط الألوان يدوياً بدقة</span>
            </div>
            <PickrColorControl
              label="خلفية الصفحة"
              value={resolved.pageBg}
              onChange={(hex) => patch({ paletteId: undefined, pageBg: hex })}
            />
            <PickrColorControl
              label="خلفية البطاقات"
              value={resolved.surfaceBg}
              onChange={(hex) => patch({ paletteId: undefined, surfaceBg: hex })}
            />
            <PickrColorControl
              label="اللون المميز والأزرار"
              value={resolved.accentBg}
              onChange={(hex) => patch({ paletteId: undefined, accentBg: hex })}
            />
            <PickrColorControl
              label="لون النصوص والعناوين"
              value={resolved.inkColor}
              onChange={(hex) => patch({ paletteId: undefined, inkColor: hex })}
            />
            <PickrColorControl
              label="لون الحدود والإطارات"
              value={resolved.borderColor}
              onChange={(hex) => patch({ paletteId: undefined, borderColor: hex })}
            />
          </div>
        </div>
      )}

      {/* TAB 2: UNIVERSAL BILINGUAL TYPOGRAPHY (AR + EN + WEIGHTS + SCALES + PERSONAS) */}
      {activeTab === 'typography' && (
        <div className="space-y-4">
          {/* Curated Bilingual Typography Personas */}
          <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#EA580C]" />
              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                شخصيات خطوط ثنائية اللغة جاهزة (عربي + إنجليزي متناسق)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TYPOGRAPHY_PERSONAS.map((persona) => {
                const isSelected =
                  resolved.displayFont === persona.arHeading &&
                  resolved.bodyFont === persona.arBody &&
                  (resolved.enDisplayFont || persona.enHeading) === persona.enHeading;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() =>
                      patch({
                        displayFont: persona.arHeading,
                        bodyFont: persona.arBody,
                        enDisplayFont: persona.enHeading,
                        enBodyFont: persona.enBody,
                      })
                    }
                    className={`p-2.5 rounded-xl border text-right transition cursor-pointer space-y-1 ${
                      isSelected
                        ? 'border-[#EA580C] bg-[#EA580C]/10 dark:bg-[#FBBF24]/15'
                        : 'border-[#D4CCBC] dark:border-[#22355E] bg-white/80 dark:bg-[#0D162E] hover:border-[#EA580C]'
                    }`}
                  >
                    <p
                      className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate"
                      style={{ fontFamily: `'${persona.arHeading}', 'Cairo', sans-serif` }}
                    >
                      {persona.nameAr}
                    </p>
                    <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                      {persona.useCaseAr}
                    </p>
                    <p className="text-[9px] font-mono text-[#EA580C] dark:text-[#FBBF24] truncate">
                      {persona.arHeading} + {persona.enHeading}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Arabic & English Font Pickers + Weight & Scale Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Arabic Fonts */}
            <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-2.5">
              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                الخطوط العربية (13 خطاً متاحاً للجميع)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    خط العناوين العربية
                  </label>
                  <select
                    value={resolved.displayFont || 'Cairo'}
                    onChange={(e) => patch({ displayFont: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {ARABIC_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelAr} — {f.styleAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    خط النصوص العربية
                  </label>
                  <select
                    value={resolved.bodyFont || 'Cairo'}
                    onChange={(e) => patch({ bodyFont: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {ARABIC_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelAr} — {f.styleAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block pt-1">
                الخطوط الإنجليزية واللاتينية (10 خطوط عالمية)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    خط العناوين الإنجليزية
                  </label>
                  <select
                    value={resolved.enDisplayFont || 'Playfair Display'}
                    onChange={(e) => patch({ enDisplayFont: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {ENGLISH_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelEn} ({f.styleAr})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    خط النصوص الإنجليزية
                  </label>
                  <select
                    value={resolved.enBodyFont || 'DM Sans'}
                    onChange={(e) => patch({ enBodyFont: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {ENGLISH_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelEn} ({f.styleAr})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Weights, Scales & Live Bilingual Preview */}
            <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    سماكة العناوين
                  </label>
                  <select
                    value={resolved.headingWeight || 800}
                    onChange={(e) => patch({ headingWeight: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {FONT_WEIGHT_OPTIONS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.labelAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                    سماكة النصوص
                  </label>
                  <select
                    value={resolved.bodyWeight || 500}
                    onChange={(e) => patch({ bodyWeight: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
                  >
                    {FONT_WEIGHT_OPTIONS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.labelAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                    <span>حجم العناوين الرئيسية</span>
                    <span className="font-mono text-[#EA580C]">{resolved.headingScale || 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={140}
                    step={5}
                    value={resolved.headingScale || 100}
                    onChange={(e) => patch({ headingScale: Number(e.target.value) })}
                    className="w-full accent-[#EA580C] cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                    <span>حجم النصوص والوصف</span>
                    <span className="font-mono text-[#EA580C]">{resolved.bodyScale || 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={85}
                    max={125}
                    step={5}
                    value={resolved.bodyScale || 100}
                    onChange={(e) => patch({ bodyScale: Number(e.target.value) })}
                    className="w-full accent-[#EA580C] cursor-pointer"
                  />
                </div>
              </div>

              {/* Live Bilingual Typography Preview */}
              <div
                className="rounded-xl p-3 border text-center space-y-1"
                style={{
                  backgroundColor: resolved.pageBg,
                  borderColor: resolved.borderColor,
                  color: resolved.inkColor,
                }}
              >
                <p
                  className="truncate"
                  style={{
                    fontFamily: headingFontStack,
                    fontWeight: resolved.headingWeight || 800,
                    fontSize: `${Math.round(16 * ((resolved.headingScale || 100) / 100))}px`,
                  }}
                >
                  حِرف يدوية أصيلة · Handcrafted Editions
                </p>
                <p
                  className="truncate"
                  style={{
                    color: resolved.mutedColor,
                    fontFamily: bodyFontStack,
                    fontWeight: resolved.bodyWeight || 500,
                    fontSize: `${Math.round(12 * ((resolved.bodyScale || 100) / 100))}px`,
                  }}
                >
                  تصميم وهوية بصرية فاخرة تناسب عملاءك — Crafted with timeless quality
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ARCHITECTURE, 3D MOTION & HERO BACKDROP OPACITY */}
      {activeTab === 'architecture' && !hideArchitecture && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Geometry Controls */}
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

          {/* 3D Motion & Backdrop Image Opacity behind text */}
          <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3 space-y-3">
            <div className="flex items-center gap-1.5 pb-1.5 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
              <Layers className="w-3.5 h-3.5 text-[#EA580C]" />
              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                نظام الحركة (ثابت / متحرك / 3D) وخلفية الغلاف
              </span>
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                وضع حركة المتجر والبطاقات
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'static', label: 'ثابت هادئ' },
                    { id: 'kinetic', label: 'متحرك سلس' },
                    { id: '3d', label: 'تفاعلي 3D' },
                  ] as const
                ).map((m) => {
                  const active = (resolved.motionMode || 'kinetic') === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        patch({
                          motionMode: m.id,
                          tilt3D: m.id === '3d',
                          shineEffect: m.id !== 'static',
                        })
                      }
                      className={`py-2 px-2 rounded-xl text-[11px] font-black border transition cursor-pointer ${
                        active
                          ? 'bg-[#EA580C] text-white border-[#EA580C]'
                          : 'bg-white dark:bg-[#0D162E] text-[#334155] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] cursor-pointer bg-white dark:bg-[#0D162E] px-2.5 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E]">
                <input
                  type="checkbox"
                  checked={Boolean(resolved.tilt3D)}
                  onChange={(e) => patch({ tilt3D: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                <span>إمالة 3D للبطاقات</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] cursor-pointer bg-white dark:bg-[#0D162E] px-2.5 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E]">
                <input
                  type="checkbox"
                  checked={Boolean(resolved.shineEffect)}
                  onChange={(e) => patch({ shineEffect: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                <span>لمعان ضوئي عند المرور</span>
              </label>
            </div>

            <div className="space-y-2 pt-1 border-t border-[#D4CCBC]/60 dark:border-[#22355E]">
              <span className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                شفافية صورة الغلاف خلف النص (لإبراز العنوان بوضوح)
              </span>
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                  <span>وضوح/شفافية الصورة خلف النص</span>
                  <span className="font-mono text-[#EA580C]">{resolved.backdropOpacity ?? 30}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={resolved.backdropOpacity ?? 30}
                  onChange={(e) => patch({ backdropOpacity: Number(e.target.value) })}
                  className="w-full accent-[#EA580C] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                  <span>تعتيم حماية تباين النص (Scrim)</span>
                  <span className="font-mono text-[#EA580C]">{resolved.backdropScrimOpacity ?? 35}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  step={5}
                  value={resolved.backdropScrimOpacity ?? 35}
                  onChange={(e) => patch({ backdropScrimOpacity: Number(e.target.value) })}
                  className="w-full accent-[#EA580C] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                  <span>نعومة الخلفية (Blur)</span>
                  <span className="font-mono text-[#EA580C]">{resolved.backdropBlur ?? 0}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={resolved.backdropBlur ?? 0}
                  onChange={(e) => patch({ backdropBlur: Number(e.target.value) })}
                  className="w-full accent-[#EA580C] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WELCOME OFFER POPUP (ON LINK OPEN / QR SCAN) */}
      {activeTab === 'offer' && !hideWelcomeOffer && (
        <div className="rounded-xl bg-[#F7F3EA]/70 dark:bg-[#132040]/50 border border-[#D4CCBC]/70 dark:border-[#22355E] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(welcomeOffer.enabled)}
                onChange={(e) => patchOffer({ enabled: e.target.checked })}
                className="w-4 h-4 accent-[#EA580C]"
              />
              <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                تفعيل نافذة العرض الترحيبي فور فتح رابط المتجر أو مسح رمز QR
              </span>
            </label>

            <button
              type="button"
              onClick={() => setShowTestOfferModal(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>تجربة عرض النافذة الآن</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                عنوان العرض الرئيسي
              </label>
              <input
                type="text"
                value={welcomeOffer.headline}
                onChange={(e) => patchOffer({ headline: e.target.value })}
                placeholder="مثال: خصم 15% لأول طلب من متجرنا!"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                شارة المكافأة البارزة (مثال: خصم 20% أو شحن مجاني)
              </label>
              <input
                type="text"
                value={welcomeOffer.rewardHighlight || ''}
                onChange={(e) => patchOffer({ rewardHighlight: e.target.value })}
                placeholder="خصم 15% فوري"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                وصف مختصر للعرض
              </label>
              <input
                type="text"
                value={welcomeOffer.description || ''}
                onChange={(e) => patchOffer({ description: e.target.value })}
                placeholder="انسخ كود الخصم واستخدمه عند إتمام الطلب أو راسلنا عبر واتساب"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                كود الخصم (اختياري — يُنسخ بضغطة زر)
              </label>
              <input
                type="text"
                value={welcomeOffer.couponCode || ''}
                onChange={(e) => patchOffer({ couponCode: e.target.value.toUpperCase() })}
                placeholder="WELCOME15"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-mono font-black text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                اتجاه وحركة ظهور العرض
              </label>
              <select
                value={welcomeOffer.motion || 'slide-rtl'}
                onChange={(e) => patchOffer({ motion: e.target.value as WelcomeOfferMotion })}
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                <option value="slide-rtl">انزلاق من اليمين لليسار (RTL)</option>
                <option value="slide-ltr">انزلاق من اليسار لليمين (LTR)</option>
                <option value="spotlight-pulse">ظهور بؤري نابض (Spotlight)</option>
                <option value="fade">تلاشي ناعم وهادئ (Fade)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                نص زر الإجراء
              </label>
              <input
                type="text"
                value={welcomeOffer.ctaLabel || ''}
                onChange={(e) => patchOffer({ ctaLabel: e.target.value })}
                placeholder="استفد من العرض الآن"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1] block mb-1">
                وظيفة الزر عند الضغط
              </label>
              <select
                value={welcomeOffer.ctaAction || 'scroll_products'}
                onChange={(e) =>
                  patchOffer({
                    ctaAction: e.target.value as NonNullable<WelcomeOfferPopupConfig['ctaAction']>,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              >
                <option value="scroll_products">الانتقال للمنتجات</option>
                <option value="whatsapp">فتح محادثة واتساب بالعرض</option>
                <option value="close">إغلاق النافذة ومتابعة التصفح</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-[#D4CCBC]/60 dark:border-[#22355E] space-y-2">
            <label className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] block">
              سلوك العرض بعد أن يُغلق العميل الرسالة الترحيبية:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'hide_after_close',
                    label: 'يختفي تماماً بعد الإغلاق',
                    hint: 'لا يظهر أي شريط بالأعلى (موصى به)',
                  },
                  {
                    id: 'static_bar',
                    label: 'شريط تذكير ثابت بالأعلى',
                    hint: 'شريط رفيع هادئ مع زر إغلاق',
                  },
                  {
                    id: 'scrolling_bar',
                    label: 'شريط متحرك يجري بالأعلى',
                    hint: 'شريط إعلاني متحرك مع زر إغلاق',
                  },
                ] as const
              ).map((opt) => {
                const currentBehavior =
                  welcomeOffer.topBarBehavior ||
                  (welcomeOffer.showTopBar ? 'static_bar' : 'hide_after_close');
                const isSelected = currentBehavior === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      patchOffer({
                        topBarBehavior: opt.id,
                        showTopBar: opt.id !== 'hide_after_close',
                      })
                    }
                    className={`p-2.5 rounded-xl border text-right transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#EA580C]/15 border-[#EA580C] text-[#0C1427] dark:text-[#F7F3EA] ring-1 ring-[#EA580C]'
                        : 'bg-white dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] hover:border-[#EA580C]/60'
                    }`}
                  >
                    <span className="block text-[11px] font-black">{opt.label}</span>
                    <span className="block text-[10px] opacity-80 mt-0.5">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Live Preview Modal for Welcome Offer */}
      {showTestOfferModal && (
        <WelcomeOfferPopupModal
          storageKey="studio_preview_test"
          offer={{ ...welcomeOffer, enabled: true }}
          accentBg={resolved.accentBg}
          accentInk={resolved.accentInk}
          surfaceBg={resolved.surfaceBg}
          inkColor={resolved.inkColor}
          mutedColor={resolved.mutedColor}
          borderColor={resolved.borderColor}
          isDark={resolved.isDarkTheme}
          forceOpen
          onDismiss={() => setShowTestOfferModal(false)}
          onAction={() => setShowTestOfferModal(false)}
        />
      )}
    </div>
  );
};
