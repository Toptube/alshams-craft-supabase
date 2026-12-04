import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Monitor,
  Moon,
  Search,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  X,
} from 'lucide-react';
import {
  StoreThemeOverrides,
  StorefrontThemeId,
  StorefrontThemeSpec,
  UNIFIED_THEME_CATEGORIES,
  WORLD_STOREFRONT_THEME_LIST,
  normalizeStorefrontThemeId,
} from '../../lib/storefrontThemes';
import { ensureThemeFontsLoaded } from '../../lib/themeFonts';
import {
  THEME_GOVERNANCE_UPDATED_EVENT,
  ThemeStoreGovernanceConfig,
  getStoredThemeGovernance,
  getVisibleStorefrontThemes,
  saveThemeGovernanceCloud,
  syncThemeGovernanceFromCloud,
} from '../../services/themeStoreGovernanceService';
import { playButtonClickSound, playSuccessSound } from '../../lib/sounds';
import { ThemeArchitectureThumbnail } from './ThemeArchitectureThumbnail';
import { FullScreenThemePreview } from './FullScreenThemePreview';
import { PreviewShowcaseProduct } from '../../data/themePreviewShowcase';

export interface UnifiedThemeStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoHome?: () => void;
  activeThemeId?: string | null;
  initialOverrides?: StoreThemeOverrides;
  storeName?: string;
  storeLogo?: string;
  currencySymbol?: string;
  previewProducts?: PreviewShowcaseProduct[];
  audience?: 'artisan' | 'supplier' | 'marketplace' | 'suppliers_market' | 'admin_governance';
  isSuperAdmin?: boolean;
  adminEmail?: string;
  onApplyTheme?: (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => void | Promise<void>;
  onPreviewTheme?: (themeId: StorefrontThemeId) => void;
  onOpenProStudio?: (themeId?: StorefrontThemeId) => void;
  /** Optional Super Admin direct market apply hooks */
  onApplyToCentralMarket?: (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => void | Promise<void>;
  onApplyToSuppliersMarket?: (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => void | Promise<void>;
  centralMarketThemeId?: string;
  suppliersMarketThemeId?: string;
}

export const UnifiedThemeStoreModal: React.FC<UnifiedThemeStoreModalProps> = ({
  isOpen,
  onClose,
  onGoHome,
  activeThemeId,
  initialOverrides,
  storeName = 'متجري',
  storeLogo,
  currencySymbol = 'ج.م',
  previewProducts,
  audience = 'artisan',
  isSuperAdmin = false,
  adminEmail,
  onApplyTheme,
  onApplyToCentralMarket,
  onApplyToSuppliersMarket,
  centralMarketThemeId,
  suppliersMarketThemeId,
}) => {
  const [governance, setGovernance] = useState<ThemeStoreGovernanceConfig>(() =>
    getStoredThemeGovernance()
  );
  const [savingGov, setSavingGov] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [toneFilter, setToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'mobile' : 'desktop'
  );
  const [adminVisibilityFilter, setAdminVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [previewThemeId, setPreviewThemeId] = useState<StorefrontThemeId | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const isGovernanceView = audience === 'admin_governance' || isSuperAdmin;
  const currentId = normalizeStorefrontThemeId(activeThemeId);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const hiddenSet = useMemo(
    () => new Set(governance.hiddenThemeIds || []),
    [governance.hiddenThemeIds]
  );
  const featuredSet = useMemo(
    () => new Set(governance.featuredThemeIds || []),
    [governance.featuredThemeIds]
  );

  const baseVisibleThemes = useMemo(() => {
    return getVisibleStorefrontThemes(governance, {
      includeHidden: isGovernanceView,
      alwaysIncludeId: currentId,
    });
  }, [governance, isGovernanceView, currentId]);

  const filteredThemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseVisibleThemes.filter((t) => {
      if (toneFilter === 'dark' && !t.isDarkTheme) return false;
      if (toneFilter === 'light' && t.isDarkTheme) return false;
      if (selectedCategory !== 'الكل' && t.craftCategory !== selectedCategory) return false;

      if (isGovernanceView) {
        const isHidden = hiddenSet.has(t.id);
        if (adminVisibilityFilter === 'hidden' && !isHidden) return false;
        if (adminVisibilityFilter === 'visible' && isHidden) return false;
      }

      if (q) {
        const hay = `${t.nameAr} ${t.englishSignature} ${t.craftCategory} ${t.taglineAr} ${t.architectureTagAr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    baseVisibleThemes,
    toneFilter,
    selectedCategory,
    isGovernanceView,
    adminVisibilityFilter,
    hiddenSet,
    searchQuery,
  ]);

  const stats = useMemo(() => {
    const total = WORLD_STOREFRONT_THEME_LIST.length;
    const hidden = governance.hiddenThemeIds.length;
    return {
      total,
      visible: Math.max(0, total - hidden),
      hidden,
    };
  }, [governance.hiddenThemeIds]);

  const handleToggleThemeVisibility = async (theme: StorefrontThemeSpec) => {
    if (!isSuperAdmin) return;
    playButtonClickSound();
    const isCurrentlyHidden = hiddenSet.has(theme.id);
    const nextHidden = isCurrentlyHidden
      ? governance.hiddenThemeIds.filter((id) => id !== theme.id)
      : [...governance.hiddenThemeIds, theme.id];

    const nextCfg: ThemeStoreGovernanceConfig = {
      ...governance,
      hiddenThemeIds: nextHidden,
    };
    setGovernance(nextCfg);
    setSavingGov(true);
    await saveThemeGovernanceCloud(nextCfg, adminEmail);
    setSavingGov(false);
    playSuccessSound();
    showNotice(
      isCurrentlyHidden
        ? `تم إظهار سمة «${theme.nameAr}» للجميع`
        : `تم إخفاء سمة «${theme.nameAr}» من المتجر`
    );
  };

  const handleToggleFeatured = async (theme: StorefrontThemeSpec) => {
    if (!isSuperAdmin) return;
    playButtonClickSound();
    const isFeatured = featuredSet.has(theme.id);
    const nextFeatured = isFeatured
      ? governance.featuredThemeIds.filter((id) => id !== theme.id)
      : [theme.id, ...governance.featuredThemeIds];

    const nextCfg: ThemeStoreGovernanceConfig = {
      ...governance,
      featuredThemeIds: nextFeatured,
    };
    setGovernance(nextCfg);
    setSavingGov(true);
    await saveThemeGovernanceCloud(nextCfg, adminEmail);
    setSavingGov(false);
    showNotice(
      isFeatured
        ? `تم إزالة التمييز عن «${theme.nameAr}»`
        : `تم تمييز «${theme.nameAr}» في أعلى المتجر`
    );
  };

  const handleApplyClick = async (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => {
    if (onApplyTheme) {
      playButtonClickSound();
      setApplyingId(themeId);
      try {
        await onApplyTheme(themeId, overrides);
        playSuccessSound();
        setPreviewThemeId(null);
      } finally {
        setApplyingId(null);
      }
    } else if (onApplyToCentralMarket) {
      playButtonClickSound();
      setApplyingId(themeId);
      try {
        await onApplyToCentralMarket(themeId, overrides);
        playSuccessSound();
        setPreviewThemeId(null);
        showNotice('تم تطبيق السمة على سوق الشمساوية العام');
      } finally {
        setApplyingId(null);
      }
    }
  };

  if (!isOpen) return null;

  const pageTitle =
    audience === 'marketplace'
      ? 'سمات سوق الشمساوية'
      : audience === 'suppliers_market'
        ? 'سمات سوق الموردين'
        : 'متجر السمات';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[120] bg-[#F7F3EA] dark:bg-[#060C1A] text-[#0C1427] dark:text-[#F7F3EA] flex flex-col overflow-hidden overscroll-x-none touch-pan-y"
    >
      {/* Slim Full-Screen Page Header (54px — Full 'متجر السمات' Title Always Visible on Every Phone Width) */}
      <header className="h-[54px] px-2.5 sm:px-6 bg-[#FFFDF8] dark:bg-[#0B1326] border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        {/* Right: Back + Home + Non-Truncating Page Title */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              playButtonClickSound();
              onClose();
            }}
            aria-label="رجوع"
            title="رجوع"
            className="h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4" />
            <span className="hidden sm:inline">رجوع</span>
          </button>

          {onGoHome && (
            <button
              type="button"
              onClick={() => {
                playButtonClickSound();
                onGoHome();
              }}
              aria-label="الرئيسية"
              title="الرئيسية"
              className="h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">الرئيسية</span>
            </button>
          )}

          <div className="flex items-baseline gap-1.5 pr-0.5 shrink-0">
            <h1 className="text-[13px] sm:text-base font-black whitespace-nowrap leading-none">
              {pageTitle}
            </h1>
            <span className="text-[10px] sm:text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums shrink-0">
              ({filteredThemes.length})
            </span>
          </div>
        </div>

        {/* Left: Compact Search + Compact Tone Toggle */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Desktop Search Input */}
          <div className="relative hidden md:block w-56 lg:w-72">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم السمة أو الحرفة..."
              className="w-full h-9 pr-8 pl-3 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="بحث"
            className={`md:hidden h-8 w-8 rounded-xl border flex items-center justify-center cursor-pointer transition ${
              searchOpen || searchQuery
                ? 'bg-[#EA580C] text-white border-[#EA580C]'
                : 'bg-[#EFE9DC] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Compact Light / Dark Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
            <button
              type="button"
              onClick={() => setToneFilter('all')}
              className={`px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black cursor-pointer transition ${
                toneFilter === 'all'
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              الكل
            </button>
            <button
              type="button"
              onClick={() => setToneFilter('light')}
              aria-label="السمات الفاتحة"
              title="السمات الفاتحة"
              className={`px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                toneFilter === 'light'
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">فاتح</span>
            </button>
            <button
              type="button"
              onClick={() => setToneFilter('dark')}
              aria-label="السمات الداكنة"
              title="السمات الداكنة"
              className={`px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                toneFilter === 'dark'
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">داكن</span>
            </button>
          </div>

          {/* Live Desktop / Mobile Preview Mode Toggle for ALL 74 Themes */}
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] shrink-0"
            role="group"
            aria-label="وضع معاينة السمات"
          >
            <button
              type="button"
              onClick={() => {
                playButtonClickSound();
                setViewportMode('desktop');
              }}
              aria-label="معاينة شكل الكمبيوتر"
              title="معاينة شكل الكمبيوتر"
              className={`px-2 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                viewportMode === 'desktop'
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white shadow-xs'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">كمبيوتر</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playButtonClickSound();
                setViewportMode('mobile');
              }}
              aria-label="معاينة شكل الموبايل"
              title="معاينة شكل الموبايل"
              className={`px-2 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                viewportMode === 'mobile'
                  ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white shadow-xs'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">موبايل</span>
            </button>
          </div>
        </div>
      </header>

      {/* Expandable Mobile Search Row (Only when user taps search icon) */}
      {searchOpen && (
        <div className="md:hidden px-3 py-2 bg-[#FFFDF8] dark:bg-[#0B1326] border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم السمة أو الحرفة..."
              className="w-full h-9 pr-8 pl-3 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold focus:outline-none focus:border-[#EA580C]"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-9 h-9 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Single Clean Craft Category Strip (No source tabs, no clutter) */}
      <div className="px-3 sm:px-6 py-2.5 bg-[#EFE9DC]/65 dark:bg-[#091022] border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none min-w-0 flex-1">
          {UNIFIED_THEME_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                    : 'bg-[#FFFDF8] dark:bg-[#132040] text-[#334155] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Super Admin Compact Visibility Filter (Quiet & Unobtrusive) */}
        {isSuperAdmin && (
          <div className="hidden sm:inline-flex items-center p-0.5 rounded-xl bg-[#FFFDF8] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] shrink-0">
            {(
              [
                { id: 'all', label: `الكل (${stats.total})` },
                { id: 'visible', label: `ظاهرة (${stats.visible})` },
                { id: 'hidden', label: `مخفية (${stats.hidden})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAdminVisibilityFilter(f.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                  adminVisibilityFilter === f.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Visual Gallery Grid */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6">
        <div className="max-w-7xl mx-auto">
          {filteredThemes.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <p className="text-sm font-black">لا توجد سمات مطابقة للبحث الحالي</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('الكل');
                  setToneFilter('all');
                  setAdminVisibilityFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-black cursor-pointer"
              >
                عرض جميع السمات
              </button>
            </div>
          ) : (
            <div
              className={
                viewportMode === 'mobile'
                  ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5'
              }
            >
              {filteredThemes.map((theme) => {
                const isActive = theme.id === currentId;
                const isHidden = hiddenSet.has(theme.id);
                const isFeatured = featuredSet.has(theme.id);

                return (
                  <article
                    key={theme.id}
                    className={`rounded-2xl border overflow-hidden flex flex-col justify-between bg-[#FFFDF8] dark:bg-[#0D162E] transition-all duration-200 hover:-translate-y-0.5 ${
                      isHidden
                        ? 'opacity-65 border-dashed border-rose-400 dark:border-rose-700'
                        : isActive
                          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 shadow-md'
                          : 'border-[#D4CCBC] dark:border-[#1E2E52] hover:border-[#EA580C]/70 hover:shadow-md'
                    }`}
                  >
                    {/* Rich Architectural Photographic Thumbnail (Live Desktop OR Mobile Layout) */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        playButtonClickSound();
                        setPreviewThemeId(theme.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewThemeId(theme.id);
                        }
                      }}
                      className="relative cursor-pointer group border-b border-[#D4CCBC]/70 dark:border-[#1E2E52]"
                    >
                      <ThemeArchitectureThumbnail
                        theme={theme}
                        storeName={storeName}
                        viewportMode={viewportMode}
                      />

                      {/* Hover Quick Preview Cue */}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-xl bg-[#0C1427]/90 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-lg">
                          <Eye className="w-3.5 h-3.5 text-[#FBBF24]" />
                          <span>معاينة كاملة</span>
                        </span>
                      </div>

                      {/* Subtle Super Admin Overlay Controls (Only for Super Admin, zero clutter) */}
                      {isSuperAdmin && (
                        <div
                          className="absolute top-2 left-2 flex items-center gap-1 z-10"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={savingGov}
                            onClick={() => handleToggleThemeVisibility(theme)}
                            title={isHidden ? 'إظهار السمة للجميع' : 'إخفاء السمة عن المتاجر'}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-md cursor-pointer transition ${
                              isHidden
                                ? 'bg-rose-600 text-white'
                                : 'bg-black/55 hover:bg-black/75 text-white'
                            }`}
                          >
                            {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={savingGov}
                            onClick={() => handleToggleFeatured(theme)}
                            title={isFeatured ? 'إزالة التمييز' : 'تمييز السمة'}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-md cursor-pointer transition ${
                              isFeatured
                                ? 'bg-amber-400 text-[#0C1427]'
                                : 'bg-black/55 hover:bg-black/75 text-white'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFeatured ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Clean Unboxed Metadata + 2 Clear Actions */}
                    <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          <span className="truncate">{theme.craftCategory}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{theme.architectureTagAr}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                            {theme.nameAr}
                          </h3>
                          {isActive && (
                            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 shrink-0 inline-flex items-center gap-0.5">
                              <Check className="w-3.5 h-3.5" />
                              <span>مفعّلة</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            playButtonClickSound();
                            setPreviewThemeId(theme.id);
                          }}
                          className="flex-1 h-9 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:bg-[#E5DEC9] dark:hover:bg-[#1A2B54] text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>

                        <button
                          type="button"
                          disabled={applyingId === theme.id}
                          onClick={() => handleApplyClick(theme.id)}
                          className={`flex-1 h-9 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0C1427] dark:bg-[#EA580C] hover:opacity-90 text-white'
                          }`}
                        >
                          {applyingId === theme.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{isActive ? 'مفعّلة' : 'تطبيق'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Full-Screen Interactive Architectural Live Preview */}
      {previewThemeId && (
        <FullScreenThemePreview
          themeId={previewThemeId}
          initialOverrides={previewThemeId === currentId ? initialOverrides : undefined}
          initialDevice={viewportMode}
          storeName={storeName}
          storeLogo={storeLogo}
          currencySymbol={currencySymbol}
          realProducts={previewProducts}
          isActiveTheme={previewThemeId === currentId}
          isSuperAdmin={isSuperAdmin}
          centralMarketThemeId={centralMarketThemeId}
          suppliersMarketThemeId={suppliersMarketThemeId}
          onClose={() => setPreviewThemeId(null)}
          onApply={handleApplyClick}
          onApplyToCentralMarket={onApplyToCentralMarket}
          onApplyToSuppliersMarket={onApplyToSuppliersMarket}
        />
      )}

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-2xl bg-[#0C1427] text-[#FBBF24] text-xs font-black shadow-2xl border border-[#EA580C]/40 flex items-center gap-2 max-w-[92vw]">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
};
