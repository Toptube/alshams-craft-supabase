import React, { useEffect, useMemo, useState } from 'react';
import {
  Palette,
  Type,
  Layers,
  Check,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { MemberProfileThemeConfig } from '../../types/memberProfile';
import {
  WORLD_LANDING_THEMES,
  WorldLandingThemeId,
} from '../../lib/landingThemes';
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

interface PersonalProfileThemeStudioProps {
  value?: MemberProfileThemeConfig | null;
  onChange: (next: MemberProfileThemeConfig | null) => void;
}

const PERSONAL_PROFILE_THEME_IDS: WorldLandingThemeId[] = [
  'cairo_atelier',
  'spotlight_editorial',
  'fustat_ceramics',
  'zamalek_jewels',
  'khatt_calligraphy',
  'noir_kinetic_film',
  'lens_photography',
  'neo_swiss_grid',
  'oud_perfumery',
  'bento_creator_hub',
  'contemporary_luxury',
  'youth_graphic_label',
];

export const PersonalProfileThemeStudio: React.FC<PersonalProfileThemeStudioProps> = ({
  value,
  onChange,
}) => {
  const [tab, setTab] = useState<'presets' | 'palettes' | 'fonts'>('presets');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [paletteTone, setPaletteTone] = useState<'all' | 'light' | 'dark'>('all');

  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const current = value || {};

  const profilePresets = useMemo(
    () => PERSONAL_PROFILE_THEME_IDS.map((id) => WORLD_LANDING_THEMES[id]).filter(Boolean),
    []
  );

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

  const patch = (partial: Partial<MemberProfileThemeConfig>) => {
    onChange({
      ...current,
      ...partial,
    });
  };

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 sm:p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#EA580C]" />
          <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
            خصّص هوية صفحتك الشخصية ومعرض أعمالك (12 سمة + 50 لوحة ألوان + خطوط عربية وإنجليزية)
          </span>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>العودة للشكل الافتراضي</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#132040]">
        {[
          { id: 'presets' as const, label: 'سمات الصفحات (12)', icon: <Layers className="w-3.5 h-3.5" /> },
          { id: 'palettes' as const, label: 'مكتبة الألوان (50)', icon: <Palette className="w-3.5 h-3.5" /> },
          { id: 'fonts' as const, label: 'الخطوط والأحجام', icon: <Type className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2 px-2 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              tab === t.id
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* 12 Curated Personal Profile Themes */}
      {tab === 'presets' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {profilePresets.map((preset) => {
            const selected = current.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...current,
                    presetId: preset.id,
                    paletteId: undefined,
                    isDark: preset.isDarkTheme,
                    pageBg: preset.pageBg,
                    surfaceBg: preset.surfaceBg,
                    borderColor: preset.borderColor,
                    inkColor: preset.inkColor,
                    mutedColor: preset.mutedColor,
                    accentBg: preset.accentBg,
                    accentInk: preset.accentInk,
                    arHeadingFont: preset.defaultArHeadingFont,
                    arBodyFont: preset.defaultArBodyFont,
                    enHeadingFont: preset.defaultEnHeadingFont,
                    enBodyFont: preset.defaultEnBodyFont,
                    motionMode: preset.motionNature === 'kinetic' ? '3d' : 'static',
                  })
                }
                className={`rounded-xl border overflow-hidden text-right transition cursor-pointer flex flex-col ${
                  selected
                    ? 'border-[#EA580C] ring-2 ring-[#EA580C]/35'
                    : 'border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                }`}
              >
                <div
                  className="h-20 relative overflow-hidden p-2 flex flex-col justify-between"
                  style={{ backgroundColor: preset.pageBg }}
                >
                  <img
                    src={preset.previewImage}
                    alt={preset.nameAr}
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                  <div className="relative z-10 flex items-center justify-between">
                    <div className="flex items-center gap-0.5">
                      {preset.swatchColors.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3 h-3 rounded-full border border-white/50"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="relative z-10 flex items-center justify-between">
                    <span
                      className="px-2 py-0.5 rounded-md text-[9px] font-black"
                      style={{ backgroundColor: preset.accentBg, color: preset.accentInk }}
                    >
                      {preset.isDarkTheme ? 'داكن' : 'فاتح'}
                    </span>
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-[#132040] space-y-0.5 flex-1">
                  <p className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                    {preset.nameAr}
                  </p>
                  <p className="text-[9px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                    {preset.defaultArHeadingFont} · {preset.motionNature === 'kinetic' ? '3D' : 'هادئ'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 50 Curated Palettes */}
      {tab === 'palettes' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="ابحث في 50 لوحة لونية..."
                className="w-full pr-8 pl-2.5 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              />
            </div>
            {(['all', 'light', 'dark'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPaletteTone(t)}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black cursor-pointer ${
                  paletteTone === t
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#EFE9DC] dark:bg-[#132040] text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                {t === 'all' ? 'الكل' : t === 'light' ? 'فاتح' : 'داكن'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto overscroll-contain">
            {filteredPalettes.map((pal) => {
              const selected = current.paletteId === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => {
                    const c = paletteToLandingCustomColors(pal);
                    patch({
                      paletteId: pal.id,
                      isDark: c.mode === 'dark',
                      pageBg: c.pageBg,
                      surfaceBg: c.surfaceBg,
                      borderColor: c.borderColor,
                      inkColor: c.inkColor,
                      mutedColor: c.mutedColor,
                      accentBg: c.accentBg,
                      accentInk: c.accentInk,
                    });
                  }}
                  className={`p-2 rounded-xl border text-right cursor-pointer space-y-1 transition ${
                    selected
                      ? 'border-[#EA580C] ring-2 ring-[#EA580C]/30 bg-white dark:bg-[#132040]'
                      : 'border-[#D4CCBC] dark:border-[#22355E] bg-white/80 dark:bg-[#132040]/70 hover:border-[#EA580C]'
                  }`}
                >
                  <div className="flex h-5 rounded-md overflow-hidden border border-black/10">
                    {pal.colors.map((hex, i) => (
                      <span key={i} className="flex-1 h-full" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <span className="block text-[10px] font-black truncate">{pal.nameAr}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Full Bilingual Typography & Scale + Motion */}
      {tab === 'fonts' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {TYPOGRAPHY_PERSONAS.map((persona) => (
              <button
                key={persona.id}
                type="button"
                onClick={() =>
                  patch({
                    arHeadingFont: persona.arHeading,
                    arBodyFont: persona.arBody,
                    enHeadingFont: persona.enHeading,
                    enBodyFont: persona.enBody,
                  })
                }
                className="p-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] hover:border-[#EA580C] text-right cursor-pointer"
              >
                <p
                  className="text-[11px] font-black truncate"
                  style={{ fontFamily: `'${persona.arHeading}', 'Cairo', sans-serif` }}
                >
                  {persona.nameAr}
                </p>
                <p className="text-[9px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {persona.arHeading} + {persona.enHeading}
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] font-bold block mb-1">خط العناوين عربي</label>
              <select
                value={current.arHeadingFont || 'Cairo'}
                onChange={(e) => patch({ arHeadingFont: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ARABIC_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold block mb-1">خط النصوص عربي</label>
              <select
                value={current.arBodyFont || 'Tajawal'}
                onChange={(e) => patch({ arBodyFont: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ARABIC_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold block mb-1">خط العناوين إنجليزي</label>
              <select
                value={current.enHeadingFont || 'Playfair Display'}
                onChange={(e) => patch({ enHeadingFont: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {ENGLISH_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold block mb-1">سماكة العناوين</label>
              <select
                value={current.headingWeight || 800}
                onChange={(e) => patch({ headingWeight: Number(e.target.value) })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] text-xs font-bold"
              >
                {FONT_WEIGHT_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.labelAr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span>حجم العناوين</span>
                <span className="font-mono text-[#EA580C]">{current.headingScale || 100}%</span>
              </div>
              <input
                type="range"
                min={85}
                max={135}
                step={5}
                value={current.headingScale || 100}
                onChange={(e) => patch({ headingScale: Number(e.target.value) })}
                className="w-full accent-[#EA580C]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span>حجم النصوص</span>
                <span className="font-mono text-[#EA580C]">{current.bodyScale || 100}%</span>
              </div>
              <input
                type="range"
                min={85}
                max={120}
                step={5}
                value={current.bodyScale || 100}
                onChange={(e) => patch({ bodyScale: Number(e.target.value) })}
                className="w-full accent-[#EA580C]"
              />
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'static', label: 'ثابت' },
                  { id: 'kinetic', label: 'متحرك' },
                  { id: '3d', label: '3D' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patch({ motionMode: m.id })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-black border cursor-pointer ${
                    (current.motionMode || 'kinetic') === m.id
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
