import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Sparkles, X, Palette, Search, Sun, Moon, Layers } from 'lucide-react';
import {
  StorefrontThemeId,
  StorefrontThemeSpec,
  UNIFIED_THEME_CATEGORIES,
  WORLD_STOREFRONT_THEME_LIST,
  normalizeStorefrontThemeId,
} from '../../lib/storefrontThemes';
import { ensureThemeFontsLoaded, buildThemeFontFamily } from '../../lib/themeFonts';
import {
  THEME_GOVERNANCE_UPDATED_EVENT,
  ThemeStoreGovernanceConfig,
  getStoredThemeGovernance,
  getVisibleStorefrontThemes,
  syncThemeGovernanceFromCloud,
} from '../../services/themeStoreGovernanceService';

interface StorefrontThemeGridProps {
  activeThemeId?: string | null;
  onSelectTheme: (id: StorefrontThemeId) => void;
  onPreviewTheme: (id: StorefrontThemeId) => void;
  audience?: 'artisan' | 'supplier';
}

/**
 * شبكة اختيار السمات الموحدة (74 سمة تفاعلية: 10 سمات أصلية + 64 سمة تايجوس)
 * تحترم تلقائياً إعدادات الإظهار والإخفاء من السوبر أدمن، مع بحث وتصنيف ومعاينة فورية.
 */
export const StorefrontThemeGrid: React.FC<StorefrontThemeGridProps> = ({
  activeThemeId,
  onSelectTheme,
  onPreviewTheme,
  audience = 'artisan',
}) => {
  const currentId = normalizeStorefrontThemeId(activeThemeId);
  const [governance, setGovernance] = useState<ThemeStoreGovernanceConfig>(() =>
    getStoredThemeGovernance()
  );
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('الكل');
  const [tone, setTone] = useState<'all' | 'light' | 'dark'>('all');

  useEffect(() => {
    ensureThemeFontsLoaded();
    syncThemeGovernanceFromCloud()
      .then((cfg) => setGovernance(cfg))
      .catch(() => {});
    const onUpdated = (e: any) => {
      if (e?.detail) setGovernance(e.detail);
      else setGovernance(getStoredThemeGovernance());
    };
    window.addEventListener(THEME_GOVERNANCE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(THEME_GOVERNANCE_UPDATED_EVENT, onUpdated);
  }, []);

  const visibleThemes = useMemo(
    () => getVisibleStorefrontThemes(governance, { alwaysIncludeId: currentId }),
    [governance, currentId]
  );

  const filteredThemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleThemes.filter((t) => {
      if (tone === 'dark' && !t.isDarkTheme) return false;
      if (tone === 'light' && t.isDarkTheme) return false;
      if (category !== 'الكل' && t.craftCategory !== category) return false;
      if (q) {
        const hay = `${t.nameAr} ${t.englishSignature} ${t.craftCategory} ${t.taglineAr} ${t.architectureTagAr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleThemes, search, category, tone]);

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#EA580C]" />
          <h5 className="font-black text-xs sm:text-sm text-[#0C1427] dark:text-[#F7F3EA]">
            متجر سمات المتجر ({visibleThemes.length} سمة تفاعلية متاحة)
          </h5>
        </div>
        <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
          اضغط «معاينة» لمشاهدة الشكل الجديد على {audience === 'supplier' ? 'متجر التوريد' : 'متجرك'} الحقيقي قبل الاعتماد
        </span>
      </div>

      {/* Quick Search & Tone Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم السمة أو الحرفة (مكرمية، خزف، جلود، بنتو، أخميم...)"
            className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-white dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
          />
        </div>
        <div className="inline-flex items-center p-0.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
          {(
            [
              { id: 'all', label: 'الكل', icon: Layers },
              { id: 'light', label: 'فاتح', icon: Sun },
              { id: 'dark', label: 'داكن', icon: Moon },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTone(m.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 cursor-pointer ${
                tone === m.id
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              <m.icon className="w-3 h-3" />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {UNIFIED_THEME_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1 rounded-xl text-[10px] font-black whitespace-nowrap border transition cursor-pointer shrink-0 ${
              category === cat
                ? 'bg-[#EA580C] text-white border-[#EA580C]'
                : 'bg-white dark:bg-[#132040] text-[#334155] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[62vh] overflow-y-auto pl-1">
        {filteredThemes.map((theme) => {
          const isActive = theme.id === currentId;
          return (
            <ThemePreviewCard
              key={theme.id}
              theme={theme}
              isActive={isActive}
              onSelect={() => onSelectTheme(theme.id)}
              onPreview={() => onPreviewTheme(theme.id)}
            />
          );
        })}
      </div>
    </div>
  );
};

const ThemePreviewCard: React.FC<{
  theme: StorefrontThemeSpec;
  isActive: boolean;
  onSelect: () => void;
  onPreview: () => void;
}> = ({ theme, isActive, onSelect, onPreview }) => {
  const isCentered =
    theme.heroLayout === 'centered_maison' ||
    theme.heroLayout === 'noir_spotlight' ||
    theme.heroLayout === 'swiss_minimal' ||
    theme.heroLayout === 'arch_crest';

  const isArch = theme.cardLayout === 'arch_dome';
  const isBento = theme.cardLayout === 'bento_featured';
  const isHorizontal = theme.cardLayout === 'horizontal_split';
  const isPolaroid = theme.cardLayout === 'polaroid_pop';

  return (
    <div
      className={`rounded-2xl border-2 transition-all overflow-hidden flex flex-col justify-between bg-white dark:bg-[#0D162E] ${
        isActive
          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 shadow-md'
          : 'border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]/60'
      }`}
    >
      {/* Miniature Architectural Store Wireframe — reflects REAL layout geometry */}
      <button
        type="button"
        onClick={onPreview}
        className="w-full text-right p-3 transition-transform cursor-pointer group"
        style={{
          backgroundColor: theme.pageBg,
          color: theme.inkColor,
          fontFamily: buildThemeFontFamily(theme.bodyFont),
        }}
        title={`معاينة سمة ${theme.nameAr} على متجرك الحقيقي`}
      >
        {theme.showKineticTicker && (
          <div
            className="mb-1.5 px-2 py-0.5 text-[7px] font-black text-center rounded-md truncate"
            style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
          >
            ★ شريط إعلاني متحرك · صنع يدوي أصيل ★
          </div>
        )}

        {/* Mini Header Bar */}
        <div
          className="px-2.5 py-1.5 mb-2 flex items-center justify-between border"
          style={{
            backgroundColor: theme.surfaceBg,
            borderColor: theme.borderColor,
            borderRadius: isArch || isPolaroid ? '999px' : theme.cardRadiusClass === 'rounded-md' ? '2px' : '8px',
            boxShadow: isPolaroid ? '2px 2px 0px #18181B' : undefined,
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-3 h-3 inline-block shrink-0 ${isArch || isPolaroid ? 'rounded-full' : 'rounded-sm'}`}
              style={{ backgroundColor: theme.accentBg }}
            />
            <span
              className="text-[9px] font-black opacity-90 truncate max-w-[115px]"
              style={{ fontFamily: buildThemeFontFamily(theme.displayFont) }}
            >
              {theme.nameAr}
            </span>
          </div>
          <span
            className="px-1.5 py-0.5 text-[8px] font-black shrink-0"
            style={{
              backgroundColor: theme.accentBg,
              color: theme.accentInk,
              borderRadius: isArch || isPolaroid ? '999px' : theme.buttonRadiusClass === 'rounded-none' ? '0px' : '4px',
            }}
          >
            السلة
          </span>
        </div>

        {/* Mini Hero Section */}
        {isBento ? (
          <div className="grid grid-cols-3 gap-1.5 mb-2">
            <div
              className="col-span-2 p-2 border rounded-xl flex flex-col gap-1"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
            >
              <span className="text-[7px] font-black" style={{ color: theme.accentText }}>BENTO GRID</span>
              <div className="h-1.5 w-20 rounded-full" style={{ backgroundColor: theme.inkColor, opacity: 0.85 }} />
              <div className="h-1 w-14 rounded-full" style={{ backgroundColor: theme.mutedColor, opacity: 0.55 }} />
            </div>
            <div
              className="p-2 border rounded-xl flex flex-col items-center justify-center gap-1"
              style={{ backgroundColor: theme.accentBg, borderColor: theme.accentBg, color: theme.accentInk }}
            >
              <span className="text-[9px] font-black">★ 5.0</span>
              <span className="text-[6px] opacity-90">متجر مميز</span>
            </div>
          </div>
        ) : (
          <div
            className={`px-2.5 py-2 mb-2 border flex flex-col gap-1 ${
              isCentered ? 'items-center text-center' : 'items-start text-right'
            }`}
            style={{
              backgroundColor: theme.heroBg,
              borderColor: theme.heroBorder,
              borderRadius: isArch ? '22px 22px 10px 10px' : theme.cardRadiusClass === 'rounded-md' ? '2px' : '10px',
              boxShadow: isPolaroid ? '3px 3px 0px #18181B' : undefined,
            }}
          >
            {isArch && (
              <span
                className="w-5 h-5 rounded-full border-2 mb-0.5"
                style={{ borderColor: theme.accentBg, backgroundColor: theme.surfaceBg }}
              />
            )}
            <span
              className="text-[8px] font-bold tracking-wider truncate max-w-full"
              style={{ color: theme.accentText }}
            >
              {theme.architectureTagAr}
            </span>
            <div
              className="h-1.5 w-24 rounded-full"
              style={{ backgroundColor: theme.inkColor, opacity: 0.85 }}
            />
          </div>
        )}

        {/* Mini Product Layout Preview */}
        {isHorizontal ? (
          <div className="space-y-1.5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-1.5 border rounded-xl"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              >
                <div
                  className="w-9 h-8 rounded-lg shrink-0"
                  style={{ backgroundColor: theme.softBg, border: `1px solid ${theme.borderColor}` }}
                />
                <div className="flex-1 space-y-1">
                  <div className="h-1.5 w-16 rounded-full" style={{ backgroundColor: theme.inkColor, opacity: 0.8 }} />
                  <div className="flex items-center justify-between">
                    <span className="text-[8px] font-mono font-black" style={{ color: theme.priceColor }}>450</span>
                    <span className="h-2.5 w-8 rounded-md" style={{ backgroundColor: theme.accentBg }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className={`overflow-hidden border ${isPolaroid ? 'p-1' : ''}`}
                style={{
                  backgroundColor: theme.surfaceBg,
                  borderColor: theme.borderColor,
                  borderRadius: isArch
                    ? '28px 28px 10px 10px'
                    : theme.cardRadiusClass === 'rounded-md'
                      ? '2px'
                      : theme.cardRadiusClass === 'rounded-3xl'
                        ? '12px'
                        : '8px',
                  boxShadow: isPolaroid ? '2px 2px 0px #18181B' : undefined,
                }}
              >
                <div
                  className={`${isArch ? 'h-9 rounded-t-[26px] m-1 mb-0' : isPolaroid ? 'h-7 rounded-lg' : 'h-7'} w-auto`}
                  style={{
                    backgroundColor: theme.softBg,
                    borderBottom: isArch || isPolaroid ? undefined : `1px solid ${theme.borderColor}`,
                  }}
                />
                <div className={`p-1.5 space-y-1 ${isArch ? 'text-center' : ''}`}>
                  <div
                    className={`h-1.5 w-12 rounded-full ${isArch ? 'mx-auto' : ''}`}
                    style={{ backgroundColor: theme.inkColor, opacity: 0.75 }}
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[8px] font-mono font-black" style={{ color: theme.priceColor }}>
                      450
                    </span>
                    <span
                      className="h-2.5 w-7 inline-block"
                      style={{
                        backgroundColor: theme.accentBg,
                        borderRadius: isArch || isPolaroid ? '999px' : theme.buttonRadiusClass === 'rounded-none' ? '0px' : '3px',
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </button>

      {/* Theme Metadata & Actions */}
      <div className="p-3 space-y-2.5 border-t border-[#D4CCBC]/70 dark:border-[#22355E] flex-1 flex flex-col justify-between">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <h6 className="font-black text-xs text-[#0C1427] dark:text-[#F7F3EA] truncate">
              {theme.nameAr}
            </h6>
            {isActive && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-400 shrink-0">
                <Check className="w-3.5 h-3.5" />
                <span>مفعّلة</span>
              </span>
            )}
          </div>
          <p className="text-[10px] font-black text-[#C2410C] dark:text-[#FBBF24] truncate">
            {theme.craftCategory} · {theme.architectureTagAr}
          </p>
          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-snug line-clamp-2">
            {theme.taglineAr}
          </p>
        </div>

        <div className="flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={onPreview}
            className="flex-1 py-2 px-2.5 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] dark:bg-[#1C2A4A] dark:hover:bg-[#24365E] text-[#FBBF24] text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>معاينة على متجري</span>
          </button>

          {!isActive && (
            <button
              type="button"
              onClick={onSelect}
              className="py-2 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:bg-[#EA580C] hover:text-white text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-black transition-colors cursor-pointer whitespace-nowrap"
            >
              تحديد
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface ThemePreviewDecisionBarProps {
  previewThemeId: StorefrontThemeId;
  savedThemeId: StorefrontThemeId;
  saving?: boolean;
  onChangePreviewTheme: (id: StorefrontThemeId) => void;
  onConfirmApply: (id: StorefrontThemeId) => void;
  onCancel: () => void;
}

/**
 * شريط اتخاذ القرار العلوي أثناء المعاينة الحية للمتجر الحقيقي:
 * يسمح بالتبديل الفوري بين جميع السمات المتاحة ثم الضغط على "موافق — اعتمد السمة".
 */
export const ThemePreviewDecisionBar: React.FC<ThemePreviewDecisionBarProps> = ({
  previewThemeId,
  savedThemeId,
  saving = false,
  onChangePreviewTheme,
  onConfirmApply,
  onCancel,
}) => {
  const governance = useMemo(() => getStoredThemeGovernance(), []);
  const visibleThemes = useMemo(
    () => getVisibleStorefrontThemes(governance, { alwaysIncludeId: previewThemeId }),
    [governance, previewThemeId]
  );
  const currentTheme = WORLD_STOREFRONT_THEME_LIST.find((t) => t.id === previewThemeId);

  return (
    <div
      className="sticky top-0 z-[70] bg-[#0C1427] text-[#F7F3EA] border-b border-[#22355E] shadow-xl px-3 sm:px-5 py-2.5"
      dir="rtl"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#EA580C]/20 text-[#FBBF24] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black truncate">
              معاينة حية: <span className="text-[#FBBF24]">{currentTheme?.nameAr}</span>
            </p>
            <p className="text-[10px] text-[#94A3B8] truncate">
              {currentTheme?.architectureTagAr} · جرّب أي سمة من القائمة ولما تعجبك اضغط «موافق»
            </p>
          </div>
        </div>

        {/* Instant Switcher Dropdown + Quick Swatches */}
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <select
            value={previewThemeId}
            onChange={(e) => onChangePreviewTheme(e.target.value as StorefrontThemeId)}
            aria-label="اختيار سمة للمعاينة"
            className="px-2.5 py-1.5 rounded-xl bg-[#132040] text-[#F7F3EA] border border-[#22355E] text-xs font-black max-w-[230px] focus:outline-none focus:border-[#FBBF24]"
          >
            {visibleThemes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameAr} ({t.craftCategory})
              </option>
            ))}
          </select>

          <div className="hidden lg:flex items-center gap-1 overflow-x-auto max-w-[340px] py-0.5">
            {visibleThemes.slice(0, 10).map((t) => {
              const active = t.id === previewThemeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangePreviewTheme(t.id)}
                  title={t.nameAr}
                  className={`px-2 py-1 rounded-lg text-[10px] font-black transition flex items-center gap-1 shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-[#FBBF24] text-[#0C1427] border-[#FBBF24]'
                      : 'bg-[#132040] text-[#E2E8F0] border-[#22355E] hover:border-[#FBBF24]/60'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                    style={{ backgroundColor: t.accentBg }}
                  />
                  <span className="truncate max-w-[70px]">{t.shortNameAr}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Confirm / Cancel */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => onConfirmApply(previewThemeId)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>
              {saving
                ? 'جاري الاعتماد...'
                : previewThemeId === savedThemeId
                  ? 'السمة معتمدة حالياً ✓'
                  : 'موافق — اعتمد السمة دي لمتجري'}
            </span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 rounded-xl bg-[#132040] hover:bg-[#1E2F57] text-[#E2E8F0] border border-[#22355E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>إلغاء</span>
          </button>
        </div>
      </div>
    </div>
  );
};
