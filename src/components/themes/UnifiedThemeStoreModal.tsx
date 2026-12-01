import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Palette,
  Search,
  Sparkles,
  Star,
  Store,
  Sun,
  Moon,
  X,
  Sliders,
  ShieldCheck,
  Loader2,
  Layers,
} from 'lucide-react';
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
  saveThemeGovernanceCloud,
  syncThemeGovernanceFromCloud,
} from '../../services/themeStoreGovernanceService';
import { playButtonClickSound, playSuccessSound } from '../../lib/sounds';

export interface UnifiedThemeStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeThemeId?: string | null;
  storeName?: string;
  audience?: 'artisan' | 'supplier' | 'marketplace' | 'suppliers_market' | 'admin_governance';
  isSuperAdmin?: boolean;
  adminEmail?: string;
  onApplyTheme?: (themeId: StorefrontThemeId) => void | Promise<void>;
  onPreviewTheme?: (themeId: StorefrontThemeId) => void;
  onOpenProStudio?: (themeId?: StorefrontThemeId) => void;
  /** Optional Super Admin direct market apply hooks */
  onApplyToCentralMarket?: (themeId: StorefrontThemeId) => void | Promise<void>;
  onApplyToSuppliersMarket?: (themeId: StorefrontThemeId) => void | Promise<void>;
  centralMarketThemeId?: string;
  suppliersMarketThemeId?: string;
}

export const UnifiedThemeStoreModal: React.FC<UnifiedThemeStoreModalProps> = ({
  isOpen,
  onClose,
  activeThemeId,
  storeName = 'متجري',
  audience = 'artisan',
  isSuperAdmin = false,
  adminEmail,
  onApplyTheme,
  onPreviewTheme,
  onOpenProStudio,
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
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [toneFilter, setToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'tygos' | 'classic'>('all');
  const [adminVisibilityFilter, setAdminVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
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
    window.setTimeout(() => setToast(null), 2800);
  };

  const hiddenSet = useMemo(() => new Set(governance.hiddenThemeIds || []), [governance.hiddenThemeIds]);
  const featuredSet = useMemo(() => new Set(governance.featuredThemeIds || []), [governance.featuredThemeIds]);

  const baseVisibleThemes = useMemo(() => {
    return getVisibleStorefrontThemes(governance, {
      includeHidden: isGovernanceView,
      alwaysIncludeId: currentId,
    });
  }, [governance, isGovernanceView, currentId]);

  const filteredThemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseVisibleThemes.filter((t) => {
      if (sourceFilter !== 'all' && t.source !== sourceFilter) return false;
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
    sourceFilter,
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
      tygos: WORLD_STOREFRONT_THEME_LIST.filter((t) => t.source === 'tygos').length,
      classic: WORLD_STOREFRONT_THEME_LIST.filter((t) => t.source === 'classic').length,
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
    const res = await saveThemeGovernanceCloud(nextCfg, adminEmail);
    setSavingGov(false);
    playSuccessSound();
    showNotice(
      isCurrentlyHidden
        ? `تم إظهار سمة «${theme.nameAr}» لجميع المتاجر ${res.cloudSynced ? '☁️' : ''}`
        : `تم إخفاء سمة «${theme.nameAr}» من متجر السمات ${res.cloudSynced ? '☁️' : ''}`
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
        ? `تم إزالة «${theme.nameAr}» من السمات المميزة`
        : `تم تمييز «${theme.nameAr}» في أعلى متجر السمات ⭐`
    );
  };

  const handleBulkShowAll = async () => {
    if (!isSuperAdmin) return;
    setSavingGov(true);
    const nextCfg: ThemeStoreGovernanceConfig = { ...governance, hiddenThemeIds: [] };
    setGovernance(nextCfg);
    await saveThemeGovernanceCloud(nextCfg, adminEmail);
    setSavingGov(false);
    playSuccessSound();
    showNotice('تم تفعيل وإظهار جميع السمات الـ 74 للجميع ✨');
  };

  const handleApplyClick = async (theme: StorefrontThemeSpec) => {
    if (!onApplyTheme) return;
    playButtonClickSound();
    setApplyingId(theme.id);
    try {
      await onApplyTheme(theme.id);
      playSuccessSound();
      showNotice(`تم تفعيل سمة «${theme.nameAr}» بنجاح 🎉`);
    } finally {
      setApplyingId(null);
    }
  };

  if (!isOpen) return null;

  const headerTitle =
    audience === 'admin_governance'
      ? 'مركز إدارة متجر السمات العالمي (السوبر أدمن)'
      : audience === 'marketplace'
        ? 'متجر سمات سوق الشمساوية العام'
        : audience === 'suppliers_market'
          ? 'متجر سمات سوق موردين الشمساوية'
          : audience === 'supplier'
            ? `متجر السمات الاحترافي — ${storeName}`
            : `متجر السمات الاحترافي — ${storeName}`;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden"
    >
      <div className="w-full max-w-7xl h-[94dvh] rounded-3xl bg-[#F7F3EA] dark:bg-[#070E1E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl flex flex-col overflow-hidden">
        {/* Toast */}
        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[140] px-4 py-2.5 rounded-2xl bg-[#0C1427] text-[#FBBF24] text-xs sm:text-sm font-black shadow-2xl border border-[#EA580C]/50 flex items-center gap-2 max-w-[92vw]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">{toast}</span>
          </div>
        )}

        {/* Top Modal Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#FFFDF8] dark:bg-[#0D162E] border-b border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#EA580C] to-[#C2410C] text-white flex items-center justify-center shadow-sm shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-lg font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                  {headerTitle}
                </h2>
                <span className="px-2 py-0.5 rounded-lg bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FBBF24] text-[11px] font-black">
                  {filteredThemes.length} سمة تفاعلية
                </span>
                {isSuperAdmin && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>تحكم السوبر أدمن ({stats.visible} ظاهرة · {stats.hidden} مخفية)</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                يجمع الـ {stats.classic} سمات الأصلية + {stats.tygos} سمة تايجوس التفاعلية — معاينة وتفعيل فوري على منتجاتك الحقيقية بدون مسح أي بيانات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenProStudio && (
              <button
                type="button"
                onClick={() => onOpenProStudio(currentId)}
                className="px-3.5 py-2 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] dark:bg-[#1A2B54] text-[#FBBF24] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>استوديو التعديل الاحترافي</span>
              </button>
            )}

            {isSuperAdmin && stats.hidden > 0 && (
              <button
                type="button"
                disabled={savingGov}
                onClick={handleBulkShowAll}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>إظهار الكل</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق متجر السمات"
              className="w-9 h-9 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-rose-500 text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Search & Filter Controls */}
        <div className="px-4 sm:px-6 py-3 bg-[#EFE9DC]/70 dark:bg-[#0B1328] border-b border-[#D4CCBC] dark:border-[#22355E] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم السمة أو الحرفة (مثلاً: مكرمية، خزف، جلود، خان الخليلي، بنتو، أخميم)..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* Source Filter */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
              {(
                [
                  { id: 'all', label: `الكل (${stats.total})` },
                  { id: 'tygos', label: `سمات تايجوس (${stats.tygos})` },
                  { id: 'classic', label: `الأصلية (${stats.classic})` },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSourceFilter(s.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                    sourceFilter === s.id
                      ? 'bg-[#EA580C] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Light / Dark Filter */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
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
                  onClick={() => setToneFilter(m.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1 transition cursor-pointer ${
                    toneFilter === m.id
                      ? 'bg-[#0C1427] text-[#FBBF24] dark:bg-[#EA580C] dark:text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  <m.icon className="w-3 h-3" />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {/* Super Admin Hidden/Visible Filter */}
            {isSuperAdmin && (
              <div className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'visible', label: `الظاهرة (${stats.visible})` },
                    { id: 'hidden', label: `المخفية (${stats.hidden})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAdminVisibilityFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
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

          {/* Craft Categories Scrollable Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {UNIFIED_THEME_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-black whitespace-nowrap border transition cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                      : 'bg-white dark:bg-[#132040] text-[#334155] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Themes Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {filteredThemes.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Palette className="w-10 h-10 mx-auto text-[#94A3B8]" />
              <p className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                لا توجد سمات مطابقة للبحث الحالي
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('الكل');
                  setToneFilter('all');
                  setSourceFilter('all');
                  setAdminVisibilityFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-black cursor-pointer"
              >
                عرض جميع السمات
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredThemes.map((theme) => {
                const isActive = theme.id === currentId;
                const isHidden = hiddenSet.has(theme.id);
                const isFeatured = featuredSet.has(theme.id);
                const isArch = theme.cardLayout === 'arch_dome';
                const isBento = theme.cardLayout === 'bento_featured';
                const isHorizontal = theme.cardLayout === 'horizontal_split';
                const isPolaroid = theme.cardLayout === 'polaroid_pop';
                const isCentered =
                  theme.heroLayout === 'centered_maison' ||
                  theme.heroLayout === 'noir_spotlight' ||
                  theme.heroLayout === 'swiss_minimal' ||
                  theme.heroLayout === 'arch_crest';

                return (
                  <article
                    key={theme.id}
                    className={`rounded-2xl border-2 transition-all overflow-hidden flex flex-col justify-between bg-white dark:bg-[#0D162E] ${
                      isHidden
                        ? 'opacity-65 border-dashed border-rose-400 dark:border-rose-700'
                        : isActive
                          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 shadow-lg'
                          : 'border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]/70 hover:-translate-y-0.5'
                    }`}
                  >
                    {/* Live Mini Wireframe Mockup */}
                    <div
                      onClick={() => onPreviewTheme?.(theme.id)}
                      className={`p-3 border-b transition-colors ${
                        onPreviewTheme ? 'cursor-pointer' : ''
                      }`}
                      style={{
                        backgroundColor: theme.pageBg,
                        color: theme.inkColor,
                        borderColor: theme.borderColor,
                        fontFamily: buildThemeFontFamily(theme.bodyFont),
                      }}
                    >
                      {/* Top Status & Badges */}
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span
                          className="text-[9px] font-black px-2 py-0.5 rounded-md truncate max-w-[140px]"
                          style={{
                            backgroundColor: theme.softBg,
                            color: theme.inkColor,
                            border: `1px solid ${theme.borderColor}`,
                          }}
                        >
                          {theme.craftCategory}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {isFeatured && (
                            <span className="w-5 h-5 rounded-md bg-amber-400 text-[#0C1427] flex items-center justify-center">
                              <Star className="w-3 h-3 fill-current" />
                            </span>
                          )}
                          <span
                            className="w-3 h-3 rounded-full border border-black/20"
                            style={{ backgroundColor: theme.accentBg }}
                            title="اللون المميز"
                          />
                        </div>
                      </div>

                      {/* Mini Store Header */}
                      <div
                        className="px-2.5 py-1.5 mb-2 flex items-center justify-between border"
                        style={{
                          backgroundColor: theme.surfaceBg,
                          borderColor: theme.borderColor,
                          borderRadius: isArch || isPolaroid ? '999px' : '8px',
                        }}
                      >
                        <span
                          className="text-[10px] font-black truncate max-w-[120px]"
                          style={{
                            fontFamily: buildThemeFontFamily(theme.displayFont),
                          }}
                        >
                          {storeName}
                        </span>
                        <span
                          className="px-1.5 py-0.5 text-[8px] font-black"
                          style={{
                            backgroundColor: theme.accentBg,
                            color: theme.accentInk,
                            borderRadius: isArch || isPolaroid ? '999px' : '4px',
                          }}
                        >
                          تسوّق
                        </span>
                      </div>

                      {/* Mini Hero */}
                      {isBento ? (
                        <div className="grid grid-cols-3 gap-1.5 mb-2">
                          <div
                            className="col-span-2 p-2 border rounded-xl space-y-1"
                            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                          >
                            <div
                              className="h-1.5 w-16 rounded-full"
                              style={{ backgroundColor: theme.inkColor, opacity: 0.85 }}
                            />
                            <div
                              className="h-1 w-10 rounded-full"
                              style={{ backgroundColor: theme.mutedColor, opacity: 0.6 }}
                            />
                          </div>
                          <div
                            className="p-2 rounded-xl flex items-center justify-center text-[8px] font-black"
                            style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                          >
                            BENTO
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
                            borderRadius: isArch ? '20px 20px 8px 8px' : '8px',
                          }}
                        >
                          <span
                            className="text-[9px] font-black truncate max-w-full"
                            style={{
                              color: theme.accentText,
                              fontFamily: buildThemeFontFamily(theme.displayFont),
                            }}
                          >
                            {theme.nameAr}
                          </span>
                          <div
                            className="h-1 w-16 rounded-full"
                            style={{ backgroundColor: theme.mutedColor, opacity: 0.5 }}
                          />
                        </div>
                      )}

                      {/* Mini Products Grid */}
                      {isHorizontal ? (
                        <div className="space-y-1">
                          {[0, 1].map((i) => (
                            <div
                              key={i}
                              className="flex items-center gap-2 p-1.5 border rounded-lg"
                              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                            >
                              <div
                                className="w-8 h-6 rounded shrink-0"
                                style={{ backgroundColor: theme.softBg }}
                              />
                              <div className="flex-1 flex items-center justify-between">
                                <div
                                  className="h-1.5 w-12 rounded-full"
                                  style={{ backgroundColor: theme.inkColor, opacity: 0.7 }}
                                />
                                <span
                                  className="text-[8px] font-mono font-black"
                                  style={{ color: theme.priceColor }}
                                >
                                  480
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                          {[0, 1].map((i) => (
                            <div
                              key={i}
                              className="border overflow-hidden"
                              style={{
                                backgroundColor: theme.surfaceBg,
                                borderColor: theme.borderColor,
                                borderRadius: isArch ? '22px 22px 8px 8px' : '8px',
                                boxShadow: isPolaroid ? '2px 2px 0px #18181B' : undefined,
                              }}
                            >
                              <div
                                className="h-7"
                                style={{ backgroundColor: theme.softBg }}
                              />
                              <div className="p-1.5 flex items-center justify-between">
                                <span
                                  className="text-[8px] font-mono font-black"
                                  style={{ color: theme.priceColor }}
                                >
                                  450
                                </span>
                                <span
                                  className="h-2 w-6 rounded-sm"
                                  style={{ backgroundColor: theme.accentBg }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Metadata & Action Buttons */}
                    <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <h3 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                            {theme.nameAr}
                          </h3>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-400 shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              <span>مفعّلة</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-bold text-[#C2410C] dark:text-[#FBBF24] truncate">
                          {theme.architectureTagAr} · {theme.displayFont || 'Cairo'}
                        </p>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] line-clamp-2 leading-snug">
                          {theme.taglineAr}
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {/* Primary Artisan/Supplier/Market Actions */}
                        <div className="flex items-center gap-1.5">
                          {onPreviewTheme && (
                            <button
                              type="button"
                              onClick={() => onPreviewTheme(theme.id)}
                              className="flex-1 py-2 px-2 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] dark:bg-[#1C2A4A] text-[#FBBF24] text-[11px] font-black inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>معاينة</span>
                            </button>
                          )}

                          {onApplyTheme && (
                            <button
                              type="button"
                              disabled={applyingId === theme.id}
                              onClick={() => handleApplyClick(theme)}
                              className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                              }`}
                            >
                              {applyingId === theme.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isActive ? 'معتمدة' : 'تفعيل السمة'}</span>
                            </button>
                          )}
                        </div>

                        {/* Super Admin Governance Controls */}
                        {isSuperAdmin && (
                          <div className="pt-1.5 border-t border-[#D4CCBC]/60 dark:border-[#22355E] space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingGov}
                                onClick={() => handleToggleThemeVisibility(theme)}
                                className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 border cursor-pointer transition ${
                                  isHidden
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                }`}
                              >
                                {isHidden ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>مخفية (اضغط للإظهار)</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>ظاهرة للمتاجر</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={savingGov}
                                onClick={() => handleToggleFeatured(theme)}
                                title={isFeatured ? 'إزالة التمييز' : 'تمييز السمة بأعلى المتجر'}
                                className={`p-1.5 rounded-lg border cursor-pointer transition ${
                                  isFeatured
                                    ? 'bg-amber-400 text-[#0C1427] border-amber-500'
                                    : 'bg-[#F7F3EA] dark:bg-[#132040] text-[#64748B] border-[#D4CCBC] dark:border-[#22355E]'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isFeatured ? 'fill-current' : ''}`} />
                              </button>
                            </div>

                            {(onApplyToCentralMarket || onApplyToSuppliersMarket) && (
                              <div className="grid grid-cols-2 gap-1">
                                {onApplyToCentralMarket && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onApplyToCentralMarket(theme.id);
                                      playSuccessSound();
                                      showNotice(`تم تطبيق «${theme.nameAr}» على سوق الشمساوية العام ✅`);
                                    }}
                                    className={`py-1 px-1.5 rounded-lg text-[10px] font-black border inline-flex items-center justify-center gap-1 cursor-pointer ${
                                      centralMarketThemeId === theme.id
                                        ? 'bg-amber-500 text-[#0C1427] border-amber-600'
                                        : 'bg-[#F7F3EA] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                                    }`}
                                  >
                                    <Store className="w-3 h-3" />
                                    <span>لسوق الشمساوية</span>
                                  </button>
                                )}
                                {onApplyToSuppliersMarket && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onApplyToSuppliersMarket(theme.id);
                                      playSuccessSound();
                                      showNotice(`تم تطبيق «${theme.nameAr}» على سوق الموردين العام ✅`);
                                    }}
                                    className={`py-1 px-1.5 rounded-lg text-[10px] font-black border inline-flex items-center justify-center gap-1 cursor-pointer ${
                                      suppliersMarketThemeId === theme.id
                                        ? 'bg-amber-500 text-[#0C1427] border-amber-600'
                                        : 'bg-[#F7F3EA] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                                    }`}
                                  >
                                    <Store className="w-3 h-3" />
                                    <span>لسوق الموردين</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
