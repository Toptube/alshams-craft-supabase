import React, { useEffect, useMemo, useState } from 'react';
import {
  Palette,
  Type,
  Sparkles,
  Eye,
  Search,
  Check,
  RotateCcw,
  Video,
  Layers,
  Gift,
  Code2,
} from 'lucide-react';
import {
  LANDING_THEMES_LIST,
  LandingThemeCategory,
  resolveWorldLandingTheme,
} from '../../lib/landingThemes';
import type { LandingDesignConfig } from '../../types/landingCms';
import {
  CURATED_50_PALETTES,
  paletteToLandingCustomColors,
} from '../../lib/colorPalettesLibrary';
import {
  ARABIC_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  FONT_WEIGHT_OPTIONS,
  TYPOGRAPHY_PERSONAS,
  ensureThemeFontsLoaded,
} from '../../lib/themeFonts';
import { LandingThemeCardThumbnail } from '../landing/LandingThemeCardThumbnail';
import {
  WelcomeOfferMotion,
  WelcomeOfferPopupConfig,
  WelcomeOfferPopupModal,
} from '../common/WelcomeOfferPopupModal';

interface AdminLandingThemeStudioPanelProps {
  design: LandingDesignConfig;
  onUpdateDesign: (updater: (prev: LandingDesignConfig) => LandingDesignConfig) => void;
  onSelectAndPublish?: (updater: (prev: LandingDesignConfig) => LandingDesignConfig) => void;
  onOpenPreview: () => void;
  onOpenLiveLanding?: () => void;
}

type StudioSectionTab = 'themes' | 'colors' | 'typography' | 'backdrop_video' | 'offer';

const DEFAULT_LANDING_OFFER: WelcomeOfferPopupConfig = {
  enabled: false,
  badge: 'عرض الإطلاق المجاني — منظومة الشمساوية',
  headline: 'ابدأ مجاناً وفعّل متجرك العالمي الآن!',
  description: 'سجّل حسابك كفنان أو مورد واحصل على متجر إلكتروني متكامل وباقة التأسيس مجاناً لفترة محدودة.',
  rewardHighlight: 'مجاناً لفترة محدودة',
  couponCode: 'SHAMS2026',
  ctaLabel: 'ابدأ حسابك المجاني الآن',
  ctaAction: 'register',
  motion: 'slide-rtl',
  showTopBar: true,
};

export const AdminLandingThemeStudioPanel: React.FC<AdminLandingThemeStudioPanelProps> = ({
  design,
  onUpdateDesign,
  onSelectAndPublish,
  onOpenPreview,
  onOpenLiveLanding,
}) => {
  const [sectionTab, setSectionTab] = useState<StudioSectionTab>('themes');
  const [catFilter, setCatFilter] = useState<'all' | LandingThemeCategory>('all');
  const [motionFilter, setMotionFilter] = useState<'all' | 'static' | 'kinetic'>('all');
  const [toneFilter, setToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [paletteTone, setPaletteTone] = useState<'all' | 'light' | 'dark'>('all');
  const [testOfferOpen, setTestOfferOpen] = useState(false);

  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const activeTheme = useMemo(
    () => resolveWorldLandingTheme(design.activePreset, false, design.customColors),
    [design.activePreset, design.customColors]
  );

  const filteredThemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LANDING_THEMES_LIST.filter((t) => {
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (motionFilter !== 'all' && t.motionNature !== motionFilter) return false;
      if (toneFilter === 'light' && t.isDarkTheme) return false;
      if (toneFilter === 'dark' && !t.isDarkTheme) return false;
      if (!q) return true;
      return (
        t.nameAr.toLowerCase().includes(q) ||
        t.nameEn.toLowerCase().includes(q) ||
        t.taglineAr.toLowerCase().includes(q)
      );
    });
  }, [catFilter, motionFilter, toneFilter, searchQuery]);

  const filteredPalettes = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return CURATED_50_PALETTES.filter((p) => {
      if (paletteTone === 'light' && p.isDark) return false;
      if (paletteTone === 'dark' && !p.isDark) return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [paletteSearch, paletteTone]);

  const typo = {
    arHeadingFont: design.typography?.arHeadingFont || activeTheme.defaultArHeadingFont || 'Cairo',
    arBodyFont: design.typography?.arBodyFont || activeTheme.defaultArBodyFont || 'Tajawal',
    enHeadingFont: design.typography?.enHeadingFont || activeTheme.defaultEnHeadingFont || 'Playfair Display',
    enBodyFont: design.typography?.enBodyFont || activeTheme.defaultEnBodyFont || 'DM Sans',
    headingScale: design.typography?.headingScale ?? 100,
    bodyScale: design.typography?.bodyScale ?? 100,
    headingWeight: design.typography?.headingWeight ?? 800,
    bodyWeight: design.typography?.bodyWeight ?? 500,
  };

  const backdrop = {
    placement: design.heroBackdrop?.placement || activeTheme.heroPlacement || 'split',
    imageUrl: design.heroBackdrop?.imageUrl ?? '',
    opacity: design.heroBackdrop?.opacity ?? (activeTheme.heroPlacement === 'behind' ? 35 : 100),
    scrimOpacity: design.heroBackdrop?.scrimOpacity ?? (activeTheme.heroPlacement === 'behind' ? 45 : 0),
    blurAmount: design.heroBackdrop?.blurAmount ?? 0,
  };

  const heroVideo = design.heroVideo || { enabled: false, url: '', title: '' };
  const welcomeOffer: WelcomeOfferPopupConfig = {
    ...DEFAULT_LANDING_OFFER,
    ...(design.welcomeOffer || {}),
  };

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-4 sm:p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-black flex items-center gap-2 text-[#0C1427] dark:text-[#F7F3EA]">
            <Sparkles className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
            <span>
              متجر سمات واستوديو صفحة الهبوط ({LANDING_THEMES_LIST.length} سمة معمارية · حصري للسوبر أدمن)
            </span>
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
            السمة المفعّلة حالياً: <strong className="text-[#EA580C] dark:text-[#FBBF24]">{activeTheme.nameAr}</strong> — يمكنك تبديل السمة أو تحويل أي سمة ثابتة لـ 3D أو التحكم في الألوان والخطوط والغلاف والفيديو والعرض الترحيبي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPreview}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>معاينة حية لصفحة الهبوط</span>
          </button>
          {onOpenLiveLanding && (
            <button
              type="button"
              onClick={onOpenLiveLanding}
              className="px-4 py-2 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] text-[#FBBF24] border border-[#FBBF24]/40 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>فتح صفحة الهبوط (/landing)</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
        {(
          [
            { id: 'themes', label: `السمات (${LANDING_THEMES_LIST.length})`, icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'colors', label: 'الألوان (50 لوحة)', icon: <Palette className="w-3.5 h-3.5" /> },
            { id: 'typography', label: 'الخطوط والأحجام', icon: <Type className="w-3.5 h-3.5" /> },
            { id: 'backdrop_video', label: 'الغلاف والفيديو و 3D', icon: <Video className="w-3.5 h-3.5" /> },
            { id: 'offer', label: 'العرض الترحيبي', icon: <Gift className="w-3.5 h-3.5" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSectionTab(t.id)}
            className={`py-2 px-2.5 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              sectionTab === t.id
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-white/60 dark:hover:bg-[#0D162E]/60'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ALL 38 LANDING PAGE THEMES WITH MINIATURE VISUAL THUMBNAILS */}
      {sectionTab === 'themes' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث في سمات صفحة الهبوط (مثال: 3D، أتليه، خزف، بينتو، فخامة، سينما)..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'كل الفئات' },
                  { id: 'creative', label: 'إبداعية' },
                  { id: 'saas', label: 'منصات' },
                  { id: 'product', label: 'منتجات' },
                  { id: 'contemporary', label: 'عصرية وحرفية' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition border ${
                    catFilter === c.id
                      ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                      : 'bg-white dark:bg-[#132040] text-[#475569] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  {c.label}
                </button>
              ))}

              <span className="w-px h-5 bg-[#D4CCBC] dark:bg-[#22355E] hidden sm:inline-block" />

              {(
                [
                  { id: 'all', label: 'ثابت + 3D' },
                  { id: 'static', label: 'ثابت هادئ' },
                  { id: 'kinetic', label: 'متحرك 3D' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMotionFilter(m.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition border ${
                    motionFilter === m.id
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white dark:bg-[#132040] text-[#475569] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  {m.label}
                </button>
              ))}

              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'light', label: 'فاتح' },
                  { id: 'dark', label: 'داكن' },
                ] as const
              ).map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => setToneFilter(tone.id)}
                  className={`px-2 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition border ${
                    toneFilter === tone.id
                      ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427]'
                      : 'bg-white dark:bg-[#132040] text-[#475569] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  {tone.label}
                </button>
              ))}
            </div>
          </div>

          {/* Themes Visual Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 max-h-[540px] overflow-y-auto p-0.5 overscroll-contain">
            {filteredThemes.map((themeItem) => (
              <LandingThemeCardThumbnail
                key={themeItem.id}
                theme={themeItem}
                isSelected={design.activePreset === themeItem.id && !design.injectedTemplate?.enabled}
                onSelect={() =>
                  (onSelectAndPublish || onUpdateDesign)((d) => ({
                    ...d,
                    activePreset: themeItem.id,
                    paletteId: undefined,
                    customColors: null,
                    motionMode: themeItem.motionNature === 'kinetic' ? '3d' : 'static',
                    tilt3D: themeItem.motionNature === 'kinetic',
                    shineEffect: themeItem.motionNature === 'kinetic',
                    heroBackdrop: {
                      ...d.heroBackdrop,
                      placement: themeItem.heroPlacement,
                      imageUrl: d.heroBackdrop?.imageUrl || themeItem.previewImage,
                      opacity: themeItem.heroPlacement === 'behind' ? 35 : 100,
                      scrimOpacity: themeItem.heroPlacement === 'behind' ? 45 : 0,
                      blurAmount: 0,
                    },
                    typography: {
                      ...d.typography,
                      arHeadingFont: themeItem.defaultArHeadingFont,
                      arBodyFont: themeItem.defaultArBodyFont,
                      enHeadingFont: themeItem.defaultEnHeadingFont,
                      enBodyFont: themeItem.defaultEnBodyFont,
                    },
                    injectedTemplate: {
                      ...d.injectedTemplate,
                      enabled: false,
                    },
                  }))
                }
                onPreview={onOpenPreview}
              />
            ))}

            {/* Custom HTML/CSS Injected Card */}
            <button
              type="button"
              onClick={() =>
                (onSelectAndPublish || onUpdateDesign)((d) => ({
                  ...d,
                  activePreset: 'custom_injected',
                  injectedTemplate: {
                    ...d.injectedTemplate,
                    enabled: true,
                  },
                }))
              }
              className={`rounded-2xl border p-4 text-right flex flex-col justify-between gap-3 cursor-pointer transition ${
                design.activePreset === 'custom_injected'
                  ? 'border-[#EA580C] bg-[#EA580C]/10 ring-2 ring-[#EA580C]/30'
                  : 'border-dashed border-[#D4CCBC] dark:border-[#22355E] bg-white/70 dark:bg-[#132040]/70 hover:border-[#EA580C]'
              }`}
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-[#0C1427] text-[#FBBF24] flex items-center justify-center">
                  <Code2 className="w-5 h-5" />
                </div>
                <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  تصميم محقون مخصص (HTML/CSS)
                </h4>
                <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  تفعيل قالب HTML/CSS خارجي محقون في القسم السفلي مع ربط تلقائي ببيانات المنظومة.
                </p>
              </div>
              <span className="text-[10px] font-black text-[#EA580C]">
                {design.activePreset === 'custom_injected' ? 'مفعّل حالياً ✓' : 'اضغط للتفعيل'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: 50 CURATED COLOR PALETTES FOR LANDING PAGE */}
      {sectionTab === 'colors' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-[200px] relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="ابحث في الـ 50 لوحة لونية..."
                className="w-full pr-8 pl-3 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(['all', 'light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPaletteTone(t)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer ${
                    paletteTone === t
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-white dark:bg-[#132040] text-[#475569] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  {t === 'all' ? 'الكل (50)' : t === 'light' ? 'فاتحة' : 'داكنة'}
                </button>
              ))}
              {design.customColors && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDesign((d) => ({ ...d, paletteId: undefined, customColors: null }))
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ألوان السمة الأصلية</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-80 overflow-y-auto p-0.5 overscroll-contain">
            {filteredPalettes.map((pal) => {
              const selected = design.paletteId === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() =>
                    onUpdateDesign((d) => ({
                      ...d,
                      paletteId: pal.id,
                      customColors: paletteToLandingCustomColors(pal),
                    }))
                  }
                  className={`p-2.5 rounded-xl border text-right transition cursor-pointer space-y-1.5 ${
                    selected
                      ? 'border-[#EA580C] ring-2 ring-[#EA580C]/30 bg-white dark:bg-[#132040]'
                      : 'border-[#D4CCBC] dark:border-[#22355E] bg-white/80 dark:bg-[#132040]/70 hover:border-[#EA580C]'
                  }`}
                >
                  <div className="flex items-center h-6 rounded-lg overflow-hidden border border-black/10">
                    {pal.colors.map((hex, i) => (
                      <span key={i} className="flex-1 h-full" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      {pal.nameAr}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: BILINGUAL TYPOGRAPHY & SCALE STUDIO */}
      {sectionTab === 'typography' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TYPOGRAPHY_PERSONAS.map((persona) => {
              const isSelected =
                typo.arHeadingFont === persona.arHeading && typo.enHeadingFont === persona.enHeading;
              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() =>
                    onUpdateDesign((d) => ({
                      ...d,
                      typography: {
                        ...d.typography,
                        arHeadingFont: persona.arHeading,
                        arBodyFont: persona.arBody,
                        enHeadingFont: persona.enHeading,
                        enBodyFont: persona.enBody,
                      },
                    }))
                  }
                  className={`p-2.5 rounded-xl border text-right transition cursor-pointer space-y-1 ${
                    isSelected
                      ? 'border-[#EA580C] bg-[#EA580C]/10'
                      : 'border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] hover:border-[#EA580C]'
                  }`}
                >
                  <p
                    className="text-xs font-black truncate"
                    style={{ fontFamily: `'${persona.arHeading}', 'Cairo', sans-serif` }}
                  >
                    {persona.nameAr}
                  </p>
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {persona.arHeading} + {persona.enHeading}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-bold block mb-1">خط العناوين العربية</label>
              <select
                value={typo.arHeadingFont}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, arHeadingFont: e.target.value },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ARABIC_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">خط النصوص العربية</label>
              <select
                value={typo.arBodyFont}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, arBodyFont: e.target.value },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ARABIC_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">خط العناوين الإنجليزية</label>
              <select
                value={typo.enHeadingFont}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, enHeadingFont: e.target.value },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ENGLISH_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">خط النصوص الإنجليزية</label>
              <select
                value={typo.enBodyFont}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, enBodyFont: e.target.value },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ENGLISH_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-bold block mb-1">سماكة العناوين</label>
              <select
                value={typo.headingWeight}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, headingWeight: Number(e.target.value) },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {FONT_WEIGHT_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">سماكة النصوص</label>
              <select
                value={typo.bodyWeight}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, bodyWeight: Number(e.target.value) },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {FONT_WEIGHT_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-bold mb-1">
                <span>مقياس العناوين</span>
                <span className="font-mono text-[#EA580C]">{typo.headingScale}%</span>
              </div>
              <input
                type="range"
                min={80}
                max={140}
                step={5}
                value={typo.headingScale}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, headingScale: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#EA580C]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-bold mb-1">
                <span>مقياس النصوص</span>
                <span className="font-mono text-[#EA580C]">{typo.bodyScale}%</span>
              </div>
              <input
                type="range"
                min={85}
                max={125}
                step={5}
                value={typo.bodyScale}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    typography: { ...d.typography, bodyScale: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#EA580C]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: HERO BACKDROP OPACITY BEHIND TEXT + 3D MOTION + SMART VIDEO */}
      {sectionTab === 'backdrop_video' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Backdrop Behind Text & Opacity Controls */}
          <div className="rounded-xl bg-white/80 dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-3">
            <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
              صورة الغلاف خلف النص والشفافية (Backdrop Studio)
            </h4>
            <div>
              <label className="text-[11px] font-bold block mb-1">موضع صورة الهيرو</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'behind', label: 'خلف النص' },
                    { id: 'split', label: 'منقسم جانبي' },
                    { id: 'foreground', label: 'بارز أمامي' },
                    { id: 'hidden', label: 'إخفاء الصورة' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateDesign((d) => ({
                        ...d,
                        heroBackdrop: { ...d.heroBackdrop, placement: opt.id },
                      }))
                    }
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-black border cursor-pointer ${
                      backdrop.placement === opt.id
                        ? 'bg-[#EA580C] text-white border-[#EA580C]'
                        : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold block mb-1">
                رابط صورة خلفية مخصصة (أو اختر من الصور الجاهزة)
              </label>
              <input
                type="text"
                value={backdrop.imageUrl}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    heroBackdrop: { ...d.heroBackdrop, imageUrl: e.target.value },
                  }))
                }
                placeholder="/assets/landing-themes/craft-atelier.jpg"
                className="w-full px-3 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-mono"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  { label: 'أتليه حرفي', url: '/assets/landing-themes/craft-atelier.jpg' },
                  { label: 'سبوت لايت', url: '/assets/landing-themes/editorial-spotlight.jpg' },
                  { label: 'منظور 3D', url: '/assets/landing-themes/studio-3d.jpg' },
                  { label: 'إطلاق منتج', url: '/assets/landing-themes/product-launch.jpg' },
                  { label: 'معماري حديث', url: '/assets/landing-themes/saas-architecture.jpg' },
                ].map((presetImg) => (
                  <button
                    key={presetImg.url}
                    type="button"
                    onClick={() =>
                      onUpdateDesign((d) => ({
                        ...d,
                        heroBackdrop: { ...d.heroBackdrop, imageUrl: presetImg.url },
                      }))
                    }
                    className="px-2 py-1 rounded-lg bg-[#EFE9DC] dark:bg-[#0D162E] hover:bg-[#EA580C] hover:text-white text-[10px] font-bold cursor-pointer transition"
                  >
                    {presetImg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span>شفافية/وضوح الصورة خلف النص</span>
                  <span className="font-mono text-[#EA580C]">{backdrop.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={backdrop.opacity}
                  onChange={(e) =>
                    onUpdateDesign((d) => ({
                      ...d,
                      heroBackdrop: { ...d.heroBackdrop, opacity: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#EA580C]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span>طبقة حماية وضوح النص (Scrim)</span>
                  <span className="font-mono text-[#EA580C]">{backdrop.scrimOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  step={5}
                  value={backdrop.scrimOpacity}
                  onChange={(e) =>
                    onUpdateDesign((d) => ({
                      ...d,
                      heroBackdrop: { ...d.heroBackdrop, scrimOpacity: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#EA580C]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span>تغبيش ناعم للخلفية (Blur)</span>
                  <span className="font-mono text-[#EA580C]">{backdrop.blurAmount}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={backdrop.blurAmount}
                  onChange={(e) =>
                    onUpdateDesign((d) => ({
                      ...d,
                      heroBackdrop: { ...d.heroBackdrop, blurAmount: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#EA580C]"
                />
              </div>
            </div>
          </div>

          {/* 3D Motion Toggle + Smart Video Showcase */}
          <div className="rounded-xl bg-white/80 dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-4">
            <div className="space-y-2.5">
              <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                تحويل أي سمة بين الوضع الثابت والمتحرك و 3D
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'static', label: 'ثابت هادئ' },
                    { id: 'kinetic', label: 'متحرك سلس' },
                    { id: '3d', label: 'تفاعلي 3D' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdateDesign((d) => ({
                        ...d,
                        motionMode: mode.id,
                        tilt3D: mode.id === '3d',
                        shineEffect: mode.id !== 'static',
                      }))
                    }
                    className={`py-2 px-2 rounded-xl text-xs font-black border cursor-pointer ${
                      (design.motionMode || (activeTheme.motionNature === 'kinetic' ? '3d' : 'static')) === mode.id
                        ? 'bg-[#EA580C] text-white border-[#EA580C]'
                        : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(design.tilt3D)}
                    onChange={(e) => onUpdateDesign((d) => ({ ...d, tilt3D: e.target.checked }))}
                    className="accent-[#EA580C]"
                  />
                  <span>إمالة 3D للبطاقات</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(design.shineEffect)}
                    onChange={(e) => onUpdateDesign((d) => ({ ...d, shineEffect: e.target.checked }))}
                    className="accent-[#EA580C]"
                  />
                  <span>لمعان ضوئي عند المرور</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-[#D4CCBC]/70 dark:border-[#22355E] space-y-2.5">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(heroVideo.enabled)}
                  onChange={(e) =>
                    onUpdateDesign((d) => ({
                      ...d,
                      heroVideo: { ...heroVideo, enabled: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-[#EA580C]"
                />
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  تفعيل عرض الفيديو التعريفي الذكي في صفحة الهبوط (YouTube / Vimeo / MP4)
                </span>
              </label>

              <input
                type="text"
                value={heroVideo.url}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    heroVideo: { ...heroVideo, url: e.target.value },
                  }))
                }
                placeholder="https://www.youtube.com/watch?v=... أو رابط MP4 مباشر"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-mono"
              />
              <input
                type="text"
                value={heroVideo.title || ''}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    heroVideo: { ...heroVideo, title: e.target.value },
                  }))
                }
                placeholder="عنوان الفيديو (مثال: جولة داخل منظومة الشمساوية في 60 ثانية)"
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: LANDING PAGE WELCOME OFFER POPUP */}
      {sectionTab === 'offer' && (
        <div className="rounded-xl bg-white/80 dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4CCBC]/60 dark:border-[#22355E]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(welcomeOffer.enabled)}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, enabled: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-[#EA580C]"
              />
              <span className="text-xs font-black">
                تفعيل نافذة العرض الترحيبي عند فتح صفحة الهبوط (للزوار الجدد وحملات الإعلانات و QR)
              </span>
            </label>

            <button
              type="button"
              onClick={() => setTestOfferOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>تجربة معاينة العرض</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold block mb-1">عنوان العرض</label>
              <input
                type="text"
                value={welcomeOffer.headline}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, headline: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">شارة الميزة أو الخصم</label>
              <input
                type="text"
                value={welcomeOffer.rewardHighlight || ''}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, rewardHighlight: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold block mb-1">تفاصيل العرض</label>
              <input
                type="text"
                value={welcomeOffer.description || ''}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, description: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">كود ترويجي (اختياري)</label>
              <input
                type="text"
                value={welcomeOffer.couponCode || ''}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, couponCode: e.target.value.toUpperCase() },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-mono font-black"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">حركة ظهور العرض</label>
              <select
                value={welcomeOffer.motion || 'slide-rtl'}
                onChange={(e) =>
                  onUpdateDesign((d) => ({
                    ...d,
                    welcomeOffer: { ...welcomeOffer, motion: e.target.value as WelcomeOfferMotion },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] text-xs font-bold"
              >
                <option value="slide-rtl">انزلاق من اليمين لليسار (RTL)</option>
                <option value="slide-ltr">انزلاق من اليسار لليمين (LTR)</option>
                <option value="spotlight-pulse">ظهور بؤري نابض</option>
                <option value="fade">تلاشي ناعم</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {testOfferOpen && (
        <WelcomeOfferPopupModal
          storageKey="admin_landing_offer_preview"
          offer={{ ...welcomeOffer, enabled: true }}
          accentBg={activeTheme.accentBg}
          accentInk={activeTheme.accentInk}
          surfaceBg={activeTheme.surfaceBg}
          inkColor={activeTheme.inkColor}
          mutedColor={activeTheme.mutedColor}
          borderColor={activeTheme.borderColor}
          isDark={activeTheme.isDarkTheme}
          forceOpen
          onDismiss={() => setTestOfferOpen(false)}
          onAction={() => setTestOfferOpen(false)}
        />
      )}
    </div>
  );
};
