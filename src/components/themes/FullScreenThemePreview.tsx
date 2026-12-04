import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Monitor,
  Smartphone,
  Sliders,
  X,
  ShoppingBag,
  Heart,
  Star,
  Store,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  StoreThemeOverrides,
  StorefrontThemeId,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { buildThemeFontFamily, ensureThemeFontsLoaded } from '../../lib/themeFonts';
import {
  PreviewShowcaseProduct,
  getThemePreviewShowcase,
} from '../../data/themePreviewShowcase';
import { ProThemeCustomizerPanel } from './ProThemeCustomizerPanel';
import { playButtonClickSound, playSuccessSound } from '../../lib/sounds';

export interface FullScreenThemePreviewProps {
  themeId: StorefrontThemeId;
  initialOverrides?: StoreThemeOverrides;
  initialDevice?: 'desktop' | 'mobile';
  storeName: string;
  storeLogo?: string;
  currencySymbol?: string;
  realProducts?: PreviewShowcaseProduct[];
  isActiveTheme?: boolean;
  isSuperAdmin?: boolean;
  centralMarketThemeId?: string;
  suppliersMarketThemeId?: string;
  onClose: () => void;
  onApply: (themeId: StorefrontThemeId, overrides?: StoreThemeOverrides) => void | Promise<void>;
  onApplyToCentralMarket?: (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => void | Promise<void>;
  onApplyToSuppliersMarket?: (
    themeId: StorefrontThemeId,
    overrides?: StoreThemeOverrides
  ) => void | Promise<void>;
}

export const FullScreenThemePreview: React.FC<FullScreenThemePreviewProps> = ({
  themeId,
  initialOverrides,
  initialDevice = 'desktop',
  storeName,
  storeLogo,
  currencySymbol = 'ج.م',
  realProducts,
  isActiveTheme = false,
  isSuperAdmin = false,
  centralMarketThemeId,
  suppliersMarketThemeId,
  onClose,
  onApply,
  onApplyToCentralMarket,
  onApplyToSuppliersMarket,
}) => {
  const [overrides, setOverrides] = useState<StoreThemeOverrides | undefined>(initialOverrides);
  const [device, setDevice] = useState<'desktop' | 'mobile'>(initialDevice);
  const [studioOpen, setStudioOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [wishlist, setWishlist] = useState<Record<string, boolean>>({});
  const [cartCount, setCartCount] = useState(0);
  const [marketMenuOpen, setMarketMenuOpen] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  useEffect(() => {
    setOverrides(initialOverrides);
    setSelectedCategory('الكل');
  }, [themeId, initialOverrides]);

  const theme = useMemo(() => resolveStorefrontTheme(themeId, overrides), [themeId, overrides]);
  const showcase = useMemo(() => getThemePreviewShowcase(theme), [theme]);

  const usingRealProducts = Boolean(realProducts && realProducts.length > 0);
  const products: PreviewShowcaseProduct[] = useMemo(() => {
    if (usingRealProducts && realProducts) return realProducts;
    return showcase.items;
  }, [usingRealProducts, realProducts, showcase.items]);

  const categories = useMemo(() => {
    if (usingRealProducts) {
      const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
      return ['الكل', ...unique.slice(0, 6)];
    }
    return showcase.categories;
  }, [usingRealProducts, products, showcase.categories]);

  const visibleProducts = useMemo(() => {
    if (selectedCategory === 'الكل') return products;
    const filtered = products.filter((p) => p.category === selectedCategory);
    return filtered.length > 0 ? filtered : products;
  }, [products, selectedCategory]);

  const arch = theme.architecture || 'editorial-split';
  const displayFont = buildThemeFontFamily(theme.displayFont);
  const bodyFont = buildThemeFontFamily(theme.bodyFont);

  const isMobileFrame = device === 'mobile';
  const isCentered =
    theme.headerStyle === 'centered' ||
    theme.heroLayout === 'centered_maison' ||
    theme.heroLayout === 'noir_spotlight' ||
    theme.heroLayout === 'swiss_minimal' ||
    theme.heroLayout === 'arch_crest';
  const isHeritage = arch === 'heritage-souq' || theme.heroLayout === 'arch_crest';
  const isLookbook = arch === 'lookbook-magazine' || theme.heroLayout === 'gallery_magazine';
  const isDarkAtelier = arch === 'dark-atelier' || theme.heroLayout === 'noir_spotlight';
  const isBento = arch === 'bento-showcase' || theme.heroLayout === 'bento_mosaic';
  const isMasonry = arch === 'gallery-masonry';
  const isMuseum = arch === 'museum-strip' || theme.heroLayout === 'cinema_carousel';
  const isWorkshop = arch === 'workshop-craft';
  const isPolaroid = theme.cardLayout === 'polaroid_pop' || theme.cardStyle === 'polaroid';
  const isArchCard = theme.cardLayout === 'arch_dome' || isHeritage;

  const notify = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(null), 2600);
  };

  const handleApplyPrimary = async () => {
    playButtonClickSound();
    setApplying(true);
    try {
      await onApply(themeId, overrides);
      playSuccessSound();
    } finally {
      setApplying(false);
    }
  };

  const handleAddSampleCart = (title: string) => {
    playButtonClickSound();
    setCartCount((c) => c + 1);
    notify(`أُضيفت «${title}» لمعاينة السلة`);
  };

  const heroImage =
    (usingRealProducts && products[0]?.image) || showcase.heroImage;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[130] flex flex-col bg-[#0C1427] text-[#F7F3EA] overflow-hidden overscroll-x-none touch-pan-y"
    >
      {/* Slim Top Preview Toolbar (52px, zero clutter, single-line controls) */}
      <header className="h-[54px] px-3 sm:px-5 bg-[#0C1427] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        {/* Right: Back + Theme Name */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              playButtonClickSound();
              onClose();
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>

          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-white truncate">
              {theme.nameAr}
            </h2>
            <p className="text-[10px] text-white/60 truncate hidden sm:block">
              {theme.craftCategory} · {theme.architectureTagAr}
            </p>
          </div>
        </div>

        {/* Center: Desktop / Mobile Switcher (Desktop Only) */}
        <div className="hidden md:inline-flex items-center p-0.5 rounded-xl bg-white/10 border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setDevice('desktop')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              device === 'desktop' ? 'bg-white text-[#0C1427]' : 'text-white/75 hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>كمبيوتر</span>
          </button>
          <button
            type="button"
            onClick={() => setDevice('mobile')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              device === 'mobile' ? 'bg-white text-[#0C1427]' : 'text-white/75 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>موبايل</span>
          </button>
        </div>

        {/* Left: Customize Studio Drawer + Market Menu (Admin) + Apply */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playButtonClickSound();
              setStudioOpen((v) => !v);
            }}
            className={`h-9 px-2.5 sm:px-3 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
              studioOpen
                ? 'bg-[#FBBF24] text-[#0C1427]'
                : 'bg-white/10 hover:bg-white/15 text-[#FBBF24] border border-white/10'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">تخصيص</span>
          </button>

          {isSuperAdmin && (onApplyToCentralMarket || onApplyToSuppliersMarket) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMarketMenuOpen((v) => !v)}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="تطبيق على أسواق المنظومة"
              >
                <Store className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden lg:inline">للأسواق</span>
              </button>
              {marketMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-52 rounded-2xl bg-[#0F1A33] border border-white/15 shadow-2xl p-1.5 z-50 space-y-1">
                  {onApplyToCentralMarket && (
                    <button
                      type="button"
                      onClick={async () => {
                        setMarketMenuOpen(false);
                        await onApplyToCentralMarket(themeId, overrides);
                        playSuccessSound();
                        notify('تم تطبيق السمة على سوق الشمساوية العام');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-right text-xs font-bold text-white hover:bg-white/10 flex items-center justify-between cursor-pointer"
                    >
                      <span>تطبيق لسوق الشمساوية</span>
                      {centralMarketThemeId === themeId && (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </button>
                  )}
                  {onApplyToSuppliersMarket && (
                    <button
                      type="button"
                      onClick={async () => {
                        setMarketMenuOpen(false);
                        await onApplyToSuppliersMarket(themeId, overrides);
                        playSuccessSound();
                        notify('تم تطبيق السمة على سوق الموردين العام');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-right text-xs font-bold text-white hover:bg-white/10 flex items-center justify-between cursor-pointer"
                    >
                      <span>تطبيق لسوق الموردين</span>
                      {suppliersMarketThemeId === themeId && (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={applying}
            onClick={handleApplyPrimary}
            className="h-9 px-3 sm:px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm whitespace-nowrap disabled:opacity-60"
          >
            {applying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>{isActiveTheme && !overrides ? 'السمة المفعّلة' : 'تطبيق السمة'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Live Architectural Storefront Canvas + Optional Slide-Over Studio Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Live Preview Canvas */}
        <div
          className={`flex-1 overflow-y-auto transition-all ${
            isMobileFrame ? 'bg-[#12192B] py-5 px-3 flex justify-center items-start' : ''
          }`}
        >
          <div
            className={`w-full transition-all ${
              isMobileFrame
                ? 'max-w-[400px] min-h-[780px] rounded-[28px] overflow-hidden border-[6px] border-white/15 shadow-2xl'
                : 'min-h-full'
            }`}
            style={{
              backgroundColor: theme.pageBg,
              color: theme.inkColor,
              fontFamily: bodyFont,
            }}
          >
            {/* Subtle Notice ONLY when previewing with showcase items (0 real products yet) */}
            {!usingRealProducts && (
              <div
                className="px-4 py-1.5 text-[11px] font-bold text-center border-b"
                style={{
                  backgroundColor: theme.softBg,
                  color: theme.mutedColor,
                  borderColor: theme.borderColor,
                }}
              >
                عرض توضيحي لمعاينة شكل السمة — ستظهر منتجاتك الحقيقية مكانها تلقائياً فور إضافتها
              </div>
            )}

            {/* Kinetic Ticker for pop_atelier */}
            {theme.showKineticTicker && (
              <div
                className="py-1.5 px-4 text-[11px] font-black text-center tracking-wide"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                صناعة يدوية أصيلة · شحن مؤمّن لجميع المحافظات · تغليف هدايا فاخر
              </div>
            )}

            {/* === STOREFRONT HEADER (Respects theme.headerStyle) === */}
            <div
              className="sticky top-0 z-20 backdrop-blur-md border-b px-4 sm:px-8 h-14 flex items-center justify-between gap-4"
              style={{
                backgroundColor: `${theme.surfaceBg}EB`,
                borderColor: theme.borderColor,
              }}
            >
              <div
                className={`flex items-center gap-2.5 min-w-0 ${
                  theme.headerStyle === 'centered' ? 'mx-auto' : ''
                }`}
              >
                {storeLogo && (
                  <img
                    src={storeLogo}
                    alt={storeName}
                    className="w-8 h-8 rounded-lg object-contain border p-0.5 shrink-0"
                    style={{ borderColor: theme.borderColor, backgroundColor: theme.pageBg }}
                  />
                )}
                <span
                  className="text-base sm:text-lg font-black truncate"
                  style={{ fontFamily: displayFont, color: theme.inkColor }}
                >
                  {storeName}
                </span>
              </div>

              {!isMobileFrame && theme.headerStyle !== 'centered' && (
                <nav
                  className="hidden lg:flex items-center gap-6 text-xs font-bold"
                  style={{ color: theme.mutedColor }}
                >
                  <span>المعروضات</span>
                  <span>المجموعات</span>
                  <span>حكاية الورشة</span>
                  <span>تواصل معنا</span>
                </nav>
              )}

              <button
                type="button"
                onClick={() => notify(`سلة المعاينة تحتوي على ${cartCount} قطعة`)}
                className={`px-3 py-1.5 text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition ${theme.buttonRadiusClass}`}
                style={{
                  backgroundColor: theme.accentBg,
                  color: theme.accentInk,
                }}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>السلة</span>
                {cartCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-black/20 text-[10px] tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>

            {/* === ARCHITECTURAL HERO SECTION (10 Distinct Visual Compositions) === */}
            <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-8">
              {/* 1. LOOKBOOK MAGAZINE / DARK ATELIER FULL-BLEED COVER */}
              {isLookbook || isDarkAtelier ? (
                <div
                  className={`relative overflow-hidden border ${theme.cardRadiusClass}`}
                  style={{ borderColor: theme.borderColor }}
                >
                  <div className={isMobileFrame ? 'aspect-[4/5]' : 'aspect-[16/7] min-h-[340px]'}>
                    <img
                      src={heroImage}
                      alt={storeName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10 p-6 sm:p-10 flex flex-col justify-end">
                    <div
                      className={`max-w-2xl space-y-3 ${
                        isCentered ? 'mx-auto text-center items-center flex flex-col' : ''
                      }`}
                    >
                      <span
                        className="text-xs font-bold tracking-wide"
                        style={{ color: theme.accentText }}
                      >
                        {showcase.eyebrow}
                      </span>
                      <h1
                        className="text-2xl sm:text-4xl lg:text-5xl font-black text-white leading-[1.2] text-balance"
                        style={{ fontFamily: displayFont }}
                      >
                        {showcase.heroTitle}
                      </h1>
                      <p className="text-xs sm:text-sm text-white/80 leading-relaxed max-w-xl">
                        {showcase.heroSubtitle}
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <a
                          href="#preview-catalog"
                          className={`px-6 py-2.5 text-xs sm:text-sm font-black transition hover:opacity-90 ${theme.buttonRadiusClass}`}
                          style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                        >
                          استكشف المجموعة
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              ) : isBento ? (
                /* 2. BENTO SHOWCASE MOSAIC HERO */
                <div
                  className={`grid gap-4 ${
                    isMobileFrame ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                  }`}
                >
                  <div
                    className={`${
                      isMobileFrame ? '' : 'lg:col-span-7'
                    } p-6 sm:p-8 border flex flex-col justify-between gap-6 ${theme.cardRadiusClass}`}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  >
                    <div className="space-y-3">
                      <span className="text-xs font-bold" style={{ color: theme.accentText }}>
                        {showcase.eyebrow}
                      </span>
                      <h1
                        className="text-2xl sm:text-4xl font-black leading-[1.2] text-balance"
                        style={{ fontFamily: displayFont, color: theme.inkColor }}
                      >
                        {showcase.heroTitle}
                      </h1>
                      <p className="text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
                        {showcase.heroSubtitle}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href="#preview-catalog"
                        className={`px-6 py-2.5 text-xs sm:text-sm font-black ${theme.buttonRadiusClass}`}
                        style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                      >
                        تصفح القطع
                      </a>
                      <span className="text-xs font-bold tabular-nums" style={{ color: theme.mutedColor }}>
                        {products.length} قطعة متاحة للطلب
                      </span>
                    </div>
                  </div>

                  <div
                    className={`${
                      isMobileFrame ? 'grid-cols-2' : 'lg:col-span-5 grid-cols-2'
                    } grid gap-4`}
                  >
                    <div
                      className={`col-span-2 aspect-[16/9] overflow-hidden border ${theme.cardRadiusClass}`}
                      style={{ borderColor: theme.borderColor }}
                    >
                      <img
                        src={heroImage}
                        alt={storeName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div
                      className={`p-4 flex flex-col justify-center ${theme.cardRadiusClass}`}
                      style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                    >
                      <p className="text-2xl font-black tabular-nums">100%</p>
                      <p className="text-xs opacity-90 font-bold">صناعة يدوية أصيلة</p>
                    </div>
                    <div
                      className={`p-4 border flex flex-col justify-center ${theme.cardRadiusClass}`}
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    >
                      <p className="text-2xl font-black tabular-nums" style={{ color: theme.inkColor }}>
                        4.9 ★
                      </p>
                      <p className="text-xs font-bold" style={{ color: theme.mutedColor }}>
                        تقييم المقتنين
                      </p>
                    </div>
                  </div>
                </div>
              ) : isHeritage ? (
                /* 3. HERITAGE SOUQ / ARCH CREST HERO */
                <div
                  className="p-6 sm:p-10 border-2 border-double rounded-3xl text-center space-y-6"
                  style={{
                    backgroundColor: theme.heroBg,
                    borderColor: theme.heroBorder,
                  }}
                >
                  <div className="max-w-2xl mx-auto space-y-3">
                    <p className="text-xs font-bold tracking-wide" style={{ color: theme.accentText }}>
                      {showcase.eyebrow}
                    </p>
                    <h1
                      className="text-2xl sm:text-4xl lg:text-5xl font-black leading-[1.22] text-balance"
                      style={{ fontFamily: displayFont, color: theme.inkColor }}
                    >
                      {showcase.heroTitle}
                    </h1>
                    <p className="text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
                      {showcase.heroSubtitle}
                    </p>
                  </div>

                  <div
                    className={`grid gap-4 max-w-4xl mx-auto items-end ${
                      isMobileFrame ? 'grid-cols-3' : 'grid-cols-3'
                    }`}
                  >
                    {[products[1]?.image || heroImage, heroImage, products[2]?.image || heroImage].map(
                      (src, idx) => (
                        <div
                          key={idx}
                          className={`overflow-hidden border ${
                            idx === 1 ? 'aspect-[3/4]' : 'aspect-[4/5]'
                          }`}
                          style={{
                            borderColor: theme.borderColor,
                            borderRadius: '999px 999px 18px 18px',
                          }}
                        >
                          <img
                            src={src}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )
                    )}
                  </div>
                </div>
              ) : isMuseum ? (
                /* 4. MUSEUM PANORAMIC STRIP HERO */
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b" style={{ borderColor: theme.borderColor }}>
                    <div className="space-y-2 max-w-2xl">
                      <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.accentText }}>
                        EXHIBITION 01 · {theme.craftCategory}
                      </span>
                      <h1
                        className="text-2xl sm:text-4xl font-black leading-[1.2]"
                        style={{ fontFamily: displayFont, color: theme.inkColor }}
                      >
                        {showcase.heroTitle}
                      </h1>
                    </div>
                    <p className="text-xs sm:text-sm max-w-sm leading-relaxed" style={{ color: theme.mutedColor }}>
                      {showcase.heroSubtitle}
                    </p>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                    {products.slice(0, 4).map((item, i) => (
                      <div
                        key={item.id}
                        className="min-w-[250px] sm:min-w-[300px] snap-start border overflow-hidden shrink-0"
                        style={{
                          backgroundColor: theme.surfaceBg,
                          borderColor: theme.borderColor,
                          borderRadius: '14px',
                        }}
                      >
                        <div className="aspect-[16/10] overflow-hidden relative">
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <span
                            className="absolute top-2.5 right-2.5 px-2 py-0.5 text-[10px] font-mono font-bold rounded"
                            style={{ backgroundColor: theme.pageBg, color: theme.inkColor }}
                          >
                            0{i + 1}
                          </span>
                        </div>
                        <div className="p-3.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-black truncate">{item.title}</span>
                          <span className="text-xs font-mono font-black shrink-0" style={{ color: theme.priceColor }}>
                            {item.price.toLocaleString('ar-EG')} {currencySymbol}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* 5. EDITORIAL SPLIT / WORKSHOP CRAFT / MINIMAL GRID / MODERN BOUTIQUE */
                <div
                  className={`grid gap-6 sm:gap-10 items-stretch ${
                    isCentered || isMobileFrame ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                  } ${isCentered ? 'text-center' : ''}`}
                >
                  <div
                    className={`flex flex-col justify-center space-y-4 ${
                      isCentered
                        ? 'max-w-2xl mx-auto items-center'
                        : isMobileFrame
                          ? ''
                          : 'lg:col-span-5'
                    }`}
                  >
                    <span className="text-xs font-bold tracking-wide" style={{ color: theme.accentText }}>
                      {showcase.eyebrow}
                    </span>
                    <h1
                      className="text-2xl sm:text-4xl lg:text-5xl font-black leading-[1.2] text-balance"
                      style={{ fontFamily: displayFont, color: theme.inkColor }}
                    >
                      {showcase.heroTitle}
                    </h1>
                    <p className="text-sm leading-relaxed max-w-xl" style={{ color: theme.mutedColor }}>
                      {showcase.heroSubtitle}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <a
                        href="#preview-catalog"
                        className={`px-6 py-2.5 text-xs sm:text-sm font-black transition hover:opacity-90 ${theme.buttonRadiusClass}`}
                        style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                      >
                        تصفح المعروضات
                      </a>
                      {isWorkshop && (
                        <span
                          className={`px-4 py-2.5 text-xs font-bold border inline-flex items-center gap-1.5 ${theme.buttonRadiusClass}`}
                          style={{ borderColor: theme.borderColor, color: theme.inkColor }}
                        >
                          <Play className="w-3.5 h-3.5" style={{ color: theme.accentBg }} />
                          <span>كواليس الورشة</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={
                      isCentered
                        ? 'max-w-4xl mx-auto w-full'
                        : isMobileFrame
                          ? 'w-full'
                          : 'lg:col-span-7'
                    }
                  >
                    <div
                      className={`aspect-[16/10] w-full overflow-hidden border relative ${theme.cardRadiusClass}`}
                      style={{
                        borderColor: theme.borderColor,
                        boxShadow: isPolaroid ? '6px 6px 0px #18181B' : undefined,
                      }}
                    >
                      <img
                        src={heroImage}
                        alt={storeName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* === CATEGORY FILTER BAR === */}
            <section id="preview-catalog" className="max-w-7xl mx-auto px-4 sm:px-8 pb-6">
              <div
                className="flex flex-wrap items-center justify-between gap-3 py-4 border-y"
                style={{ borderColor: theme.borderColor }}
              >
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
                  {categories.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                          theme.categoryLayout === 'circular_medallions'
                            ? 'rounded-full'
                            : theme.buttonRadiusClass
                        }`}
                        style={{
                          backgroundColor: active ? theme.accentBg : theme.surfaceBg,
                          color: active ? theme.accentInk : theme.inkColor,
                          border: `1px solid ${active ? theme.accentBg : theme.borderColor}`,
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs tabular-nums" style={{ color: theme.mutedColor }}>
                  {visibleProducts.length} قطعة
                </span>
              </div>
            </section>

            {/* === ARCHITECTURAL PRODUCT SHOWCASE GRID === */}
            <section className="max-w-7xl mx-auto px-4 sm:px-8 pb-12">
              <div
                className={
                  isMasonry && !isMobileFrame
                    ? 'columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6'
                    : theme.cardLayout === 'horizontal_split'
                      ? 'grid grid-cols-1 lg:grid-cols-2 gap-5'
                      : `grid gap-6 ${
                          isMobileFrame
                            ? 'grid-cols-1'
                            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        }`
                }
              >
                {visibleProducts.map((product, index) => {
                  const isBentoFeatured =
                    (isBento || theme.cardLayout === 'bento_featured') &&
                    index === 0 &&
                    !isMobileFrame;
                  const isHorizontal =
                    theme.cardLayout === 'horizontal_split' || isBentoFeatured;
                  const wished = Boolean(wishlist[product.id]);

                  const cardBorderStyle = isPolaroid
                    ? `2px solid ${theme.borderColor}`
                    : theme.cardStyle === 'minimal'
                      ? 'none'
                      : `1px solid ${theme.borderColor}`;

                  return (
                    <article
                      key={product.id}
                      className={`group overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 ${
                        isBentoFeatured ? 'sm:col-span-2' : ''
                      } ${isMasonry ? 'break-inside-avoid' : ''} ${
                        isHorizontal && !isMobileFrame
                          ? 'grid grid-cols-12 items-stretch'
                          : 'flex flex-col'
                      } ${theme.cardShadowClass}`}
                      style={{
                        backgroundColor:
                          theme.cardStyle === 'minimal' ? 'transparent' : theme.surfaceBg,
                        border: cardBorderStyle,
                        borderRadius: isArchCard
                          ? '120px 120px 20px 20px'
                          : isPolaroid
                            ? '16px'
                            : undefined,
                        boxShadow: isPolaroid ? '4px 4px 0px #18181B' : undefined,
                      }}
                    >
                      {/* Media */}
                      <div
                        className={`relative overflow-hidden ${
                          isHorizontal && !isMobileFrame
                            ? 'col-span-5 min-h-[200px]'
                            : isMasonry
                              ? index % 2 === 0
                                ? 'aspect-[3/4]'
                                : 'aspect-[4/3]'
                              : theme.imageFrameClass
                        } ${isPolaroid ? 'm-2.5 rounded-xl' : ''}`}
                        style={{
                          backgroundColor: theme.softBg,
                          borderRadius: isArchCard ? '110px 110px 12px 12px' : undefined,
                        }}
                      >
                        <img
                          src={product.image}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setWishlist((prev) => ({ ...prev, [product.id]: !prev[product.id] }))
                          }
                          aria-label="المفضلة"
                          className="absolute top-3 left-3 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md cursor-pointer transition"
                          style={{
                            backgroundColor: wished ? theme.accentBg : 'rgba(15,15,15,0.55)',
                            color: wished ? theme.accentInk : '#FFFFFF',
                          }}
                        >
                          <Heart className={`w-3.5 h-3.5 ${wished ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      {/* Content */}
                      <div
                        className={`${
                          isHorizontal && !isMobileFrame ? 'col-span-7' : 'flex-1'
                        } p-4 flex flex-col justify-between gap-3 ${isArchCard ? 'text-center' : ''}`}
                      >
                        <div className="space-y-1.5">
                          <div
                            className={`flex items-center gap-2 text-[11px] ${
                              isArchCard ? 'justify-center' : 'justify-between'
                            }`}
                            style={{ color: theme.mutedColor }}
                          >
                            <span>
                              {isMuseum ? `${String(index + 1).padStart(2, '0')} / ` : ''}
                              {product.category}
                              {product.badge ? ` · ${product.badge}` : ''}
                            </span>
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              4.9
                            </span>
                          </div>

                          <h3
                            className="text-base font-black leading-snug"
                            style={{ fontFamily: displayFont, color: theme.inkColor }}
                          >
                            {product.title}
                          </h3>
                          <p
                            className="text-xs line-clamp-2 leading-relaxed"
                            style={{ color: theme.mutedColor }}
                          >
                            {product.subtitle}
                          </p>
                        </div>

                        <div
                          className={`pt-2 border-t flex items-center justify-between gap-2 ${
                            isArchCard ? 'flex-col' : ''
                          }`}
                          style={{ borderColor: theme.borderColor }}
                        >
                          <div className="flex items-baseline gap-2 tabular-nums">
                            <span className="text-base font-black" style={{ color: theme.priceColor }}>
                              {product.price.toLocaleString('ar-EG')} {currencySymbol}
                            </span>
                            {product.compareAtPrice && product.compareAtPrice > product.price && (
                              <span
                                className="text-xs line-through opacity-60"
                                style={{ color: theme.mutedColor }}
                              >
                                {product.compareAtPrice.toLocaleString('ar-EG')}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddSampleCart(product.title)}
                            className={`px-3.5 py-2 text-xs font-black cursor-pointer transition hover:opacity-90 whitespace-nowrap ${theme.buttonRadiusClass} ${
                              isArchCard ? 'w-full' : ''
                            }`}
                            style={{
                              backgroundColor: theme.accentBg,
                              color: theme.accentInk,
                            }}
                          >
                            أضف للسلة
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* === ARTISAN STORY SECTION === */}
            <section
              className="border-t py-10 px-4 sm:px-8"
              style={{ backgroundColor: theme.softBg, borderColor: theme.borderColor }}
            >
              <div className="max-w-4xl mx-auto text-center space-y-3">
                <span className="text-xs font-bold" style={{ color: theme.accentText }}>
                  عن {storeName}
                </span>
                <h2
                  className="text-xl sm:text-3xl font-black"
                  style={{ fontFamily: displayFont, color: theme.inkColor }}
                >
                  {showcase.storyTitle}
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto" style={{ color: theme.mutedColor }}>
                  {showcase.storyBody}
                </p>
              </div>
            </section>

            {/* === CLEAN STOREFRONT FOOTER === */}
            <footer
              className="border-t py-6 px-4 sm:px-8 text-center text-xs"
              style={{
                backgroundColor: theme.surfaceBg,
                borderColor: theme.borderColor,
                color: theme.mutedColor,
              }}
            >
              <span className="font-bold" style={{ color: theme.inkColor, fontFamily: displayFont }}>
                {storeName}
              </span>
              <span className="mx-2">·</span>
              <span>منظومة الشمساوية للحرف اليدوية</span>
            </footer>
          </div>
        </div>

        {/* === SLIDE-OVER STUDIO CUSTOMIZER DRAWER (Desktop Side Panel / Mobile Bottom Sheet) === */}
        {studioOpen && (
          <aside className="fixed inset-x-0 bottom-0 h-[72dvh] lg:static lg:h-full lg:w-[400px] xl:w-[440px] z-40 bg-[#F7F3EA] dark:bg-[#0B1328] text-[#0C1427] dark:text-[#F7F3EA] border-t lg:border-t-0 lg:border-r border-[#D4CCBC] dark:border-[#22355E] shadow-2xl flex flex-col shrink-0 rounded-t-3xl lg:rounded-none">
            <div className="px-4 py-3 border-b border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#EA580C]" />
                <span className="text-xs sm:text-sm font-black">استوديو تخصيص السمة</span>
              </div>
              <button
                type="button"
                onClick={() => setStudioOpen(false)}
                className="w-8 h-8 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق التخصيص"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <ProThemeCustomizerPanel
                themeId={themeId}
                overrides={overrides}
                onChange={setOverrides}
                compact
                title="الألوان والخطوط والهندسة"
              />
            </div>
            <div className="p-3 border-t border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] shrink-0">
              <button
                type="button"
                disabled={applying}
                onClick={handleApplyPrimary}
                className="w-full py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>اعتماد السمة بهذه التعديلات</span>
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Subtle Toast */}
      {actionToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-2xl bg-[#0C1427] text-[#FBBF24] border border-[#EA580C]/40 text-xs font-black shadow-2xl flex items-center gap-2 max-w-[90vw]">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{actionToast}</span>
        </div>
      )}
    </div>
  );
};
