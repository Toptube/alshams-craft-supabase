import React, { useState, useEffect, useRef } from 'react';
import {
  AlShamsBrandIcon,
  AlShamsBrandLogo,
  AlShamsFalconEmblem,
} from '../brand/BrandAssets';
import {
  LandingCmsConfig,
  DEFAULT_LANDING_MEDIA,
  getStoredLandingCmsConfig,
  saveStoredLandingCmsConfig,
  normalizeLandingMediaUrl,
} from '../../types/landingCms';
import { syncPlatformSettingsFromCloud } from '../../services/marketplaceCartService';
import {
  MarketplaceBuilderConfig,
  getStoredMarketBuilderConfig,
  saveStoredMarketBuilderConfig,
} from '../../types/marketplaceBuilder';
import { useFeatureFlags } from '../../types/featureFlags';
import { supabase } from '../../lib/supabase';
import { AlShamsWelcomeGate } from './AlShamsWelcomeGate';
import { AlShamsAudioPlayer, AlShamsAudioPlayerHandle } from './AlShamsAudioPlayer';
import { InjectedLandingRenderer } from './InjectedLandingRenderer';
import { LandingBrandMark } from './LandingBrandMark';
import { LandingSystemsDrawer, LandingSystemsExplorerSection } from './LandingSystemsShowcase';
import { AppDownloadMenuButton } from '../layout/AppDownloadMenuButton';
import { LiveSyncUpdateButton } from '../layout/LiveSyncUpdateButton';
import { LanguageSwitcher } from '../layout/LanguageSwitcher';
import { setStoredLanguage, useTranslation } from '../../lib/i18n';
import { localizeCraftTerm, setStoredPublicLocale } from '../../lib/publicLocale';
import { resolveWorldLandingTheme } from '../../lib/landingThemes';
import { WORLD_STOREFRONT_THEMES_LIST } from '../../lib/storefrontThemes';
import { buildThemeFontFamily, ensureThemeFontsLoaded } from '../../lib/themeFonts';
import { WelcomeOfferPopupModal } from '../common/WelcomeOfferPopupModal';
import { useSubscriptionPackagesConfig } from '../../types/subscriptions';
import { getLandingPackageCopyEn } from './landingTranslationsEn';
import {
  LandingShamousaFilterBanner,
  ShamousaLandingWidget,
} from './ShamousaLandingWidget';
import type { LandingSectionFilter } from '../../services/shamousaLandingEngine';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Gift,
  Layers,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  Send,
  ShoppingBag,
  Sliders,
  Star,
  Store,
  Sun,
  Truck,
  User,
  X,
} from 'lucide-react';

interface LiveMarketProduct {
  id: string;
  brand_name: string;
  artist_name?: string;
  store_slug: string;
  product_name: string;
  craft_name?: string;
  category?: string;
  store_price?: number;
  retail_price?: number;
  image_url?: string | null;
}

interface LiveSupplierEntry {
  id: string;
  brand_name: string;
  owner_name?: string;
  governorate?: string;
  store_slug?: string;
  logo_url?: string | null;
}

interface LandingPageProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenRegisterSupplier?: () => void;
  onOpenMarketplace?: () => void;
  onOpenSuppliersMarket?: () => void;
  onOpenAbout?: () => void;
  onOpenStore?: (slug: string) => void;
  onOpenSupplierStore?: (slug: string) => void;
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  previewCmsOverride?: LandingCmsConfig;
  isPreview?: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenLogin,
  onOpenRegister,
  onOpenRegisterSupplier,
  onOpenMarketplace,
  onOpenSuppliersMarket,
  onOpenAbout,
  onOpenStore,
  onOpenSupplierStore,
  isDarkMode = false,
  onToggleTheme,
  previewCmsOverride,
  isPreview = false,
}) => {
  const audioPlayerRef = useRef<AlShamsAudioPlayerHandle | null>(null);
  const { lang, dir } = useTranslation();
  const isEn = lang !== 'ar';
  const isRTL = !isEn && dir === 'rtl';
  const DirectionalArrow = isRTL ? ArrowLeft : ArrowRight;

  const handleQuickToggleLandingLang = () => {
    const next = isEn ? 'ar' : 'en';
    setStoredLanguage(next);
    setStoredPublicLocale(next);
  };

  const isExactRootLandingPath =
    typeof window === 'undefined'
      ? true
      : ((window.location.pathname || '/').replace(/\/+$/, '') || '/') === '/';

  const [isWelcomeGateOpen, setIsWelcomeGateOpen] = useState<boolean>(() => {
    if (isPreview) return false;
    if (!isExactRootLandingPath) return false;
    try {
      return sessionStorage.getItem('alshams_welcome_gate_session_done') !== 'true';
    } catch {
      return true;
    }
  });
  const [isSystemsDrawerOpen, setIsSystemsDrawerOpen] = useState(false);
  const [isDrawerAudioPlaying, setIsDrawerAudioPlaying] = useState(false);

  const handleOpenSystemsDrawer = () => {
    setIsDrawerAudioPlaying(Boolean(audioPlayerRef.current?.isPlaying));
    setIsSystemsDrawerOpen(true);
  };

  const handleToggleLandingAudio = () => {
    const wasPlaying = Boolean(audioPlayerRef.current?.isPlaying);
    audioPlayerRef.current?.togglePlay();
    setIsDrawerAudioPlaying(!wasPlaying);
  };
  const [pkgPreviewTrack, setPkgPreviewTrack] = useState<'artisan' | 'supplier'>('artisan');
  const [demoSelectedPkgIds, setDemoSelectedPkgIds] = useState<string[]>([
    'core_free',
    'storefront_catalog',
    'ai_assistants',
  ]);
  const [liveCms, setLiveCms] = useState<LandingCmsConfig>(() => getStoredLandingCmsConfig());
  const [marketBuilderConfig, setMarketBuilderConfig] = useState<MarketplaceBuilderConfig>(() =>
    getStoredMarketBuilderConfig()
  );
  const flags = useFeatureFlags();

  const cms = previewCmsOverride || liveCms;
  const design = cms.designConfig;
  const theme = resolveWorldLandingTheme(design?.activePreset, isDarkMode, design?.customColors);

  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const landingHeadingFont = buildThemeFontFamily(
    design?.typography?.arHeadingFont || theme.defaultArHeadingFont,
    design?.typography?.enHeadingFont || theme.defaultEnHeadingFont
  );
  const landingBodyFont = buildThemeFontFamily(
    design?.typography?.arBodyFont || theme.defaultArBodyFont,
    design?.typography?.enBodyFont || theme.defaultEnBodyFont
  );
  const landingHeadingWeight = design?.typography?.headingWeight || 800;
  const landingBodyWeight = design?.typography?.bodyWeight || 500;
  const landingHeadingScale = (design?.typography?.headingScale || 100) / 100;
  const landingBodyScale = (design?.typography?.bodyScale || 100) / 100;
  const landingMotionMode =
    design?.motionMode || (theme.motionNature === 'kinetic' ? '3d' : 'static');
  const landingTilt3D =
    typeof design?.tilt3D === 'boolean' ? design.tilt3D : landingMotionMode === '3d';
  const landingShine =
    typeof design?.shineEffect === 'boolean' ? design.shineEffect : landingMotionMode !== 'static';

  const heroPlacement = design?.heroBackdrop?.placement || theme.heroPlacement || 'split';
  const heroBackdropOpacity = Math.max(0, Math.min(100, design?.heroBackdrop?.opacity ?? (heroPlacement === 'behind' ? 35 : 100)));
  const heroScrimOpacity = Math.max(0, Math.min(90, design?.heroBackdrop?.scrimOpacity ?? (heroPlacement === 'behind' ? 45 : 0)));
  const heroBlurAmount = Math.max(0, Math.min(16, design?.heroBackdrop?.blurAmount ?? 0));

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [liveProducts, setLiveProducts] = useState<LiveMarketProduct[]>([]);
  const [liveSuppliers, setLiveSuppliers] = useState<LiveSupplierEntry[]>([]);
  const [shamousaLandingFilter, setShamousaLandingFilter] = useState<LandingSectionFilter | null>(null);

  const isLandingSectionVisible = (sectionId: string) =>
    !shamousaLandingFilter || shamousaLandingFilter.visibleSectionIds.includes(sectionId);
  const [marketsLoaded, setMarketsLoaded] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [galleryImgFailed, setGalleryImgFailed] = useState(false);
  const [supplierImgFailed, setSupplierImgFailed] = useState(false);

  // Feedback modal (wired to POST /api/public/feedback)
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedbackName, setFeedbackName] = useState('');
  const [feedbackCraft, setFeedbackCraft] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackContact, setFeedbackContact] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  const storefrontThemesCount = WORLD_STOREFRONT_THEMES_LIST.length;
  const subscriptionPackages = useSubscriptionPackagesConfig();

  useEffect(() => {
    const onMarketBuilderUpdated = (e: any) => {
      if (e?.detail) {
        setMarketBuilderConfig(e.detail);
      } else {
        setMarketBuilderConfig(getStoredMarketBuilderConfig());
      }
    };
    window.addEventListener('alshams_market_builder_updated', onMarketBuilderUpdated);
    return () => {
      window.removeEventListener('alshams_market_builder_updated', onMarketBuilderUpdated);
    };
  }, []);

  useEffect(() => {
    if (previewCmsOverride) return;
    let active = true;
    const onCmsUpdated = () => setLiveCms(getStoredLandingCmsConfig());
    window.addEventListener('alshams_landing_cms_updated', onCmsUpdated);

    // Always pull the latest cloud landing CMS + active theme + marketBuilder config on mount
    syncPlatformSettingsFromCloud()
      .then(() => {
        if (!active) return;
        setLiveCms(getStoredLandingCmsConfig());
        setMarketBuilderConfig(getStoredMarketBuilderConfig());
      })
      .catch(() => {});

    fetch(`/api/platform-settings?_t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const cloudCms = json?.settings?.landingCms || json?.landingCms;
        if (cloudCms && typeof cloudCms === 'object') {
          saveStoredLandingCmsConfig(cloudCms);
          setLiveCms(getStoredLandingCmsConfig());
        }
        const cloudMarketBuilder = json?.settings?.marketBuilder || json?.marketBuilder;
        if (cloudMarketBuilder && typeof cloudMarketBuilder === 'object') {
          saveStoredMarketBuilderConfig(cloudMarketBuilder);
          setMarketBuilderConfig(getStoredMarketBuilderConfig());
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('alshams_landing_cms_updated', onCmsUpdated);
    };
  }, [previewCmsOverride]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [prodRes, supRes] = await Promise.all([
          fetch('/api/public/marketplace?limit=6').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/public/suppliers?limit=6').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!active) return;
        let prods = Array.isArray(prodRes?.products)
          ? prodRes.products
          : Array.isArray(prodRes?.items)
          ? prodRes.items
          : [];
        let sups = Array.isArray(supRes?.suppliers)
          ? supRes.suppliers
          : Array.isArray(supRes?.items)
          ? supRes.items
          : [];

        // Direct Supabase fallback if API proxy is unavailable (reads from public_marketplace_products view)
        if (prods.length === 0) {
          const { data: sbProds, error: sbProdsError } = await supabase
            .from('public_marketplace_products')
            .select('id, product_name, craft_name, category, retail_price, store_price, image_url, brand_name, artist_name, store_slug')
            .order('created_at', { ascending: false })
            .limit(6);
          if (sbProdsError) {
            console.error('[LandingPage] public_marketplace_products query failed:', sbProdsError);
          } else if (Array.isArray(sbProds) && sbProds.length > 0) {
            prods = sbProds;
          }
        }
        if (sups.length === 0) {
          const { data: sbSups } = await supabase
            .from('platform_suppliers')
            .select('id, brand_name, owner_name, governorate, store_slug, logo_url')
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(6);
          if (Array.isArray(sbSups) && sbSups.length > 0) {
            sups = sbSups;
          }
        }

        if (!active) return;
        setLiveProducts(prods.slice(0, 6));
        setLiveSuppliers(sups.slice(0, 6));
      } finally {
        if (active) setMarketsLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Custom Injected HTML/CSS Template fallback controlled by Super Admin
  const injected = design?.injectedTemplate;
  if (design?.activePreset === 'custom_injected' && injected?.enabled && injected.html.trim().length > 0) {
    return (
      <InjectedLandingRenderer
        cms={cms}
        isPreview={isPreview}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onOpenRegisterSupplier={onOpenRegisterSupplier}
        onOpenWelcomeGate={() => setIsWelcomeGateOpen(true)}
        isDarkMode={isDarkMode}
        onToggleTheme={onToggleTheme}
      />
    );
  }

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackName.trim() || !feedbackMessage.trim()) return;
    setFeedbackSubmitting(true);
    try {
      const res = await fetch('/api/public/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: feedbackName.trim(),
          craft: feedbackCraft.trim(),
          rating: feedbackRating,
          message: feedbackMessage.trim(),
          contact: feedbackContact.trim(),
        }),
      });
      if (res.ok) {
        setFeedbackSuccess(true);
        setFeedbackName('');
        setFeedbackCraft('');
        setFeedbackMessage('');
        setFeedbackContact('');
      }
    } catch {
      // ignore transient network error
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const heroImageSrc = normalizeLandingMediaUrl(
    design?.heroBackdrop?.imageUrl || design?.heroImageUrl || theme.previewImage,
    theme.previewImage || DEFAULT_LANDING_MEDIA.heroImageUrl
  );
  const galleryImageSrc = normalizeLandingMediaUrl(design?.materialsImageUrl, DEFAULT_LANDING_MEDIA.materialsImageUrl);
  const supplierImageSrc = normalizeLandingMediaUrl(design?.supplierImageUrl, DEFAULT_LANDING_MEDIA.supplierImageUrl);

  const parseLandingVideoEmbed = (rawUrl?: string): { type: 'iframe' | 'video'; src: string } | null => {
    const u = (rawUrl || '').trim();
    if (!u) return null;
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u)) return { type: 'video', src: u };
    const ytMatch = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch?.[1]) return { type: 'iframe', src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0` };
    const vimeoMatch = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch?.[1]) return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
    return null;
  };
  const parsedHeroVideo = design?.heroVideo?.enabled ? parseLandingVideoEmbed(design?.heroVideo?.url) : null;

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroImageSrc]);
  useEffect(() => {
    setGalleryImgFailed(false);
  }, [galleryImageSrc]);
  useEffect(() => {
    setSupplierImgFailed(false);
  }, [supplierImageSrc]);

  const isCenteredHero =
    theme.heroVariant === 'centered_monument' || heroPlacement === 'behind' || heroPlacement === 'foreground';
  const isSwissHero = theme.heroVariant === 'swiss_grid';

  const faqs = isEn
    ? [
        {
          q: 'What do I get free forever as soon as I sign up?',
          a: 'You immediately receive the forever-free Core Starter Package, including your complete Personal Profile (skill level, bio, showcase portfolio & expert lessons), daily launch guide, and access to the Al-Shamsawiya community.',
        },
        {
          q: 'Are all other pro packages really free for a limited time?',
          a: `Yes! To celebrate our launch, you can activate the Global Storefront (${storefrontThemesCount} themes and growing automatically), Cost Calculator, Inventory & Treasuries, HR Payroll, and Supplier Barcode POS completely free for a limited time.`,
        },
        {
          q: 'Does the platform still work if my workshop or shop loses internet?',
          a: 'Yes — Al-Shamsawiya saves your invoices and inventory locally on your device without interruption, and automatically syncs everything securely to the cloud the moment your connection returns.',
        },
        {
          q: 'What is the difference between an Artisan/Workshop account and a Supplier account?',
          a: 'Artisan & Workshop accounts focus on precision cost & waste calculation, production work orders, smart catalogs, and global storefronts. Supplier accounts focus on central warehouses, wholesale/retail pricing tiers, lightning-fast POS terminals, multi-branch operations, and the B2B Suppliers Market.',
        },
      ]
    : [
        {
          q: 'ما الذي تحصل عليه مجاناً للأبد فور التسجيل؟',
          a: 'تحصل على الباقة الأساسية المجانية للأبد وتشمل «صفحتي الشخصية» لتحديد مستواك وعرض نبذتك ومعرض أعمالك ومشاركاتك التدريبية أو التسويقية، بالإضافة لدليل التأسيس اليومي ومجتمع عيلة الشمساوية.',
        },
        {
          q: 'هل فعلاً باقي الباقات مجانية حالياً لفترة محدودة؟',
          a: `نعم! بمناسبة الإطلاق، يمكنك تفعيل باقات المتجر العالمي (${storefrontThemesCount} سمة حالياً وتزيد تلقائياً)، حاسبة التكاليف، المخازن والخزائن، الموارد البشرية، وكاشير نقاط البيع للموردين مجاناً بالكامل لفترة محدودة.`,
        },
        {
          q: 'هل المنظومة تعمل لو الإنترنت قطع في الورشة أو المحل؟',
          a: 'نعم — تحفظ الشمساوية فواتيرك ومخزونك محلياً على جهازك دون توقف، وبمجرد عودة الإنترنت تتزامن كل البيانات تلقائياً مع السحابة بأمان تام.',
        },
        {
          q: 'ما الفرق بين حساب الفنان/الورشة وحساب المورد؟',
          a: 'حساب الفنان والورشة يركز على حاسبة التكاليف والهدر، أوامر التشغيل، الكتالوج والمتجر العالمي. وحساب المورد يركز على المخزن المركزي، شرائح الجملة والقطاعي، كاشير POS السريع، الفروع المتعددة، وسوق الموردين B2B.',
        },
      ];

  const handleOpenSupplierRegister = () => {
    if (onOpenRegisterSupplier) onOpenRegisterSupplier();
    else onOpenRegister();
  };

  return (
    <div
      data-alshams-landing="true"
      style={{
        backgroundColor: theme.pageBg,
        color: theme.inkColor,
        fontFamily: landingBodyFont,
      }}
      className="min-h-screen w-full max-w-full overflow-x-clip font-sans transition-colors duration-300"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <style>{`
[data-alshams-landing="true"] {
  font-family: ${landingBodyFont};
  ${landingBodyScale !== 1 ? `font-size: ${Math.round(landingBodyScale * 100)}%;` : ''}
}
[data-alshams-landing="true"] h1,
[data-alshams-landing="true"] h2,
[data-alshams-landing="true"] h3 {
  font-family: ${landingHeadingFont};
  font-weight: ${landingHeadingWeight};
}
${landingBodyWeight !== 500 ? `[data-alshams-landing="true"] p { font-weight: ${landingBodyWeight}; }` : ''}
${
  landingTilt3D
    ? `[data-alshams-landing="true"] section article,
[data-alshams-landing="true"] .landing-3d-card {
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease;
  transform-style: preserve-3d;
}
[data-alshams-landing="true"] section article:hover,
[data-alshams-landing="true"] .landing-3d-card:hover {
  transform: perspective(900px) rotateX(2.5deg) rotateY(-2.5deg) translateY(-5px) scale(1.012);
}`
    : ''
}
${
  landingShine
    ? `[data-alshams-landing="true"] section article { position: relative; overflow: hidden; }
[data-alshams-landing="true"] section article::after {
  content: '';
  position: absolute;
  inset: 0;
  width: 42%;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent);
  transform: translateX(-140%) skewX(-20deg);
  pointer-events: none;
}
[data-alshams-landing="true"] section article:hover::after {
  animation: alshamsShineSweep 0.85s ease-out;
}`
    : ''
}
`}</style>

      {/* Landing Page Welcome Offer Popup (Controlled by Super Admin) */}
      <WelcomeOfferPopupModal
        storageKey="alshams_landing_welcome_offer"
        offer={design?.welcomeOffer}
        accentBg={theme.accentBg}
        accentInk={theme.accentInk}
        surfaceBg={theme.surfaceBg}
        inkColor={theme.inkColor}
        mutedColor={theme.mutedColor}
        borderColor={theme.borderColor}
        isDark={theme.isDarkTheme}
        isPreview={isPreview}
        onAction={(action, url) => {
          if (action === 'register') onOpenRegister();
          else if (action === 'login') onOpenLogin();
          else if (action === 'scroll_products') {
            document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'url' && url) {
            window.location.href = url;
          }
        }}
      />
      {/* 1. Clean Single-Row Top Bar: Menu + Fluid Brand | Desktop Nav | Compact Icon Actions */}
      <header
        style={{
          backgroundColor: theme.pageBg,
          borderColor: theme.borderColor,
        }}
        className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b backdrop-blur-md bg-opacity-95"
      >
        <div className="w-full max-w-7xl mx-auto px-1.5 min-[375px]:px-2 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1 min-[375px]:gap-1.5 sm:gap-4 min-w-0">
          {/* Zone 1 (Start): 3-Line Side Menu + Fluid Always-Visible Brand Mark */}
          <div className="flex items-center gap-1 min-[375px]:gap-1.5 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial">
            <button
              type="button"
              onClick={handleOpenSystemsDrawer}
              aria-label={isEn ? 'Systems menu and explorer' : 'القائمة الجانبية واستكشاف الأنظمة'}
              title={isEn ? 'Explore Systems' : 'القائمة الجانبية والأنظمة'}
              style={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              className={`w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9 ${theme.buttonRadius} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer`}
            >
              <Menu className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4 sm:w-[18px] sm:h-[18px]" />
            </button>

            <LandingBrandMark theme={theme} isEn={isEn} showSubtitle={false} />
          </div>

          {/* Zone 2: Concise Single-Line Navigation Links (Desktop Only) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-bold shrink-0" style={{ color: theme.mutedColor }}>
            <button
              type="button"
              onClick={() => setIsSystemsDrawerOpen(true)}
              style={{ color: theme.accentText }}
              className="inline-flex items-center gap-1.5 font-black hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>{isEn ? 'Explore Systems' : 'استكشف الأنظمة'}</span>
            </button>
            <a href="#systems-explorer" className="hover:opacity-80 transition whitespace-nowrap shrink-0">
              {isEn ? 'Workshops & Suppliers' : 'للورش والموردين'}
            </a>
            <a href="#packages" className="hover:opacity-80 transition whitespace-nowrap shrink-0">
              {isEn ? 'Build Your Plan' : 'فصّل اشتراكك'}
            </a>
            {flags.artisanMarketplaceEnabled && onOpenMarketplace && (
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isEn ? 'Marketplace' : 'سوق الشمساوية'}
              </button>
            )}
            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isEn ? 'Our Story' : 'من نحن'}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLogin}
              className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEn ? 'Sign In' : 'تسجيل الدخول'}
            </button>
          </nav>

          {/* Zone 3 (End): Compact Icon Controls — Sign In + Audio + Download + Language + Theme */}
          <div className="flex items-center gap-0.5 min-[375px]:gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenLogin}
              aria-label={isEn ? 'Sign In' : 'تسجيل الدخول'}
              title={isEn ? 'Sign In' : 'تسجيل الدخول'}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9 ${theme.buttonRadius} inline-flex items-center justify-center shrink-0 hover:opacity-90 transition cursor-pointer shadow-xs active:scale-95`}
            >
              <LogIn className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4" />
            </button>

            {!isPreview && (
              <div className="hidden min-[375px]:inline-flex shrink-0">
                <AlShamsAudioPlayer
                  ref={audioPlayerRef}
                  variant="header_icon"
                  buttonRadiusClass={theme.buttonRadius}
                  buttonStyle={{
                    backgroundColor: theme.softSurfaceBg,
                    borderColor: theme.borderColor,
                    color: theme.inkColor,
                  }}
                />
              </div>
            )}

            <LiveSyncUpdateButton
              buttonRadiusClass={theme.buttonRadius}
              sizeClass="w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9"
            />

            <AppDownloadMenuButton
              buttonStyle={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              buttonRadiusClass={theme.buttonRadius}
              sizeClass="w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9"
            />

            <button
              type="button"
              onClick={handleQuickToggleLandingLang}
              aria-label={isEn ? 'Switch to Arabic' : 'Switch to English'}
              title={isEn ? 'التبديل للعربية' : 'Switch to English'}
              style={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              className={`inline-flex items-center justify-center min-w-7 h-7 px-1 text-[10px] min-[375px]:min-w-8 min-[375px]:h-8 min-[375px]:px-1.5 min-[375px]:text-[11px] sm:min-w-9 sm:h-9 sm:px-2.5 sm:text-xs ${theme.buttonRadius} border font-black shrink-0 hover:opacity-85 transition cursor-pointer`}
            >
              {isEn ? 'عربي' : 'EN'}
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  isEn
                    ? theme.isDarkTheme
                      ? 'Switch to Light Mode'
                      : 'Switch to Dark Mode'
                    : theme.isDarkTheme
                    ? 'التبديل للوضع النهاري'
                    : 'التبديل للوضع الليلي'
                }
                title={
                  isEn
                    ? theme.isDarkTheme
                      ? 'Light Mode'
                      : 'Dark Mode'
                    : theme.isDarkTheme
                    ? 'الوضع النهاري'
                    : 'الوضع الليلي'
                }
                style={{
                  backgroundColor: theme.softSurfaceBg,
                  borderColor: theme.borderColor,
                  color: theme.inkColor,
                }}
                className={`flex w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9 ${theme.buttonRadius} border items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer`}
              >
                {theme.isDarkTheme ? (
                  <Sun className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4" />
                ) : (
                  <Moon className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* شريط الفلتر التفاعلي لشموسة صفحة الهبوط (يظهر فقط عند التفعيل) */}
      <LandingShamousaFilterBanner
        filter={shamousaLandingFilter}
        onClear={() => setShamousaLandingFilter(null)}
        onCta={(action) => {
          if (action === 'register_supplier') handleOpenSupplierRegister();
          else if (action === 'open_marketplace') onOpenMarketplace?.();
          else if (action === 'open_suppliers_market') onOpenSuppliersMarket?.();
          else if (action === 'open_login') onOpenLogin();
          else onOpenRegister();
        }}
      />

      {/* 2. Architectural Hero Section — Adapts Dynamically to Active World Theme & Backdrop Studio */}
      <div id="landing-hero" />
      <section
        id="top"
        style={{ backgroundImage: theme.heroGradient }}
        className="relative pt-7 pb-10 sm:pt-14 sm:pb-16 lg:pt-20 lg:pb-20 px-4 sm:px-6 overflow-hidden"
      >
        {/* Translucent Behind-Text Backdrop Image — genuinely visible with Super Admin live Opacity, Scrim & Blur */}
        {heroPlacement !== 'hidden' && !heroImgFailed && heroImageSrc && (
          <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
            <img
              src={heroImageSrc}
              alt=""
              aria-hidden="true"
              onError={() => setHeroImgFailed(true)}
              style={{
                opacity:
                  heroPlacement === 'behind'
                    ? Math.max(0.16, heroBackdropOpacity / 100)
                    : Math.min(0.22, Math.max(0.12, (heroBackdropOpacity / 100) * 0.2)),
                filter: heroBlurAmount > 0 ? `blur(${heroBlurAmount}px)` : undefined,
              }}
              className="w-full h-full object-cover scale-105"
            />
            <div
              className="absolute inset-0"
              style={{
                background: theme.isDarkTheme
                  ? `linear-gradient(180deg, rgba(7,11,20,0.72) 0%, rgba(7,11,20,0.52) 50%, rgba(7,11,20,0.78) 100%)`
                  : `linear-gradient(180deg, rgba(247,243,234,0.78) 0%, rgba(247,243,234,0.56) 50%, rgba(247,243,234,0.82) 100%)`,
                opacity: heroPlacement === 'behind' ? Math.min(0.82, Math.max(0.58, heroScrimOpacity / 100)) : 0.62,
              }}
            />
          </div>
        )}

        <div
          className={`relative z-10 max-w-7xl mx-auto ${
            isCenteredHero || heroPlacement === 'hidden'
              ? 'flex flex-col items-center text-center gap-8 sm:gap-10'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch'
          }`}
        >
          {/* Copy Column */}
          <div
            className={`${
              isCenteredHero || heroPlacement === 'hidden'
                ? 'max-w-3xl space-y-4 sm:space-y-5'
                : 'lg:col-span-6 flex flex-col justify-center space-y-4 sm:space-y-5'
            }`}
          >
            {/* Clean Unboxed Architectural Kicker — Zero Ragged Wrapping */}
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-extrabold tracking-wide ${
                isCenteredHero || heroPlacement === 'hidden' ? 'justify-center' : ''
              }`}
              style={{ color: theme.accentText }}
            >
              <span className="whitespace-nowrap">
                {isEn ? 'Al-Shamsawiya Cloud' : 'منظومة الشمساوية السحابية'}
              </span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span className="whitespace-nowrap">
                {isEn ? 'Workshops & Suppliers' : 'للورش والموردين'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline opacity-50">·</span>
              <span className="hidden sm:inline whitespace-nowrap">
                {isEn ? 'Online & Offline' : 'أونلاين وأوفلاين'}
              </span>
            </div>

            <h1
              style={{
                fontSize: `clamp(${(1.22 * landingHeadingScale).toFixed(2)}rem, ${(2.5 * landingHeadingScale).toFixed(2)}vw, ${(2.15 * landingHeadingScale).toFixed(2)}rem)`,
                textWrap: 'balance',
                color: theme.inkColor,
              }}
              className="font-black leading-[1.26] sm:leading-[1.2] tracking-tight"
            >
              {isEn
                ? 'Run Your Workshop or Trade, Launch Your Store, and Build Your Plan Your Way.'
                : 'نظّم ورشتك أو تجارتك، افتح متجرك الخاص، واحسب مكسبك بالملّي.. وفصّل اشتراكك بمزاجك!'}
            </h1>

            <p
              style={{ color: theme.mutedColor }}
              className={`text-[13.5px] sm:text-[15.5px] font-medium leading-[1.75] max-w-xl ${
                isCenteredHero || heroPlacement === 'hidden' ? 'mx-auto' : ''
              }`}
            >
              {isEn ? (
                <>
                  Everything you need in one place: smart costing & stock (ERP), treasuries & net profits (FCA), fast supplier POS, and an online storefront with{' '}
                  <strong className="font-black" style={{ color: theme.inkColor }}>
                    {storefrontThemesCount} architectural themes
                  </strong>{' '}
                  — pick only what fits your work, with your Personal Profile free forever.
                </>
              ) : (
                <>
                  حاسبة تكاليف وهالك، مخازن وخزائن، كاشير سريع للموردين، ومتجر إلكتروني بـ{' '}
                  <strong className="font-black" style={{ color: theme.inkColor }}>
                    {storefrontThemesCount} سمة عالمية
                  </strong>{' '}
                  + صفحتك الشخصية المجانية للأبد — فصّل باقاتك على قد شغلك خطوة بخطوة بدون ما تدفع في حاجة مش محتاجها.
                </>
              )}
            </p>

            {/* Primary & Secondary Decision Actions — Balanced Mobile Stack + Crisp Desktop Row */}
            <div
              className={`flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1.5 ${
                isCenteredHero || heroPlacement === 'hidden' ? 'sm:justify-center' : ''
              }`}
            >
              <button
                type="button"
                onClick={onOpenRegister}
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                className={`w-full sm:w-auto px-5 sm:px-6 py-3.5 sm:py-3 ${theme.buttonRadius} text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 hover:opacity-92 transition cursor-pointer shadow-sm whitespace-nowrap`}
              >
                <span>{isEn ? 'Create Free Artisan / Workshop Account' : 'افتح حساب ورشة / فنان مجاناً'}</span>
                <DirectionalArrow className="w-4 h-4 shrink-0" />
              </button>

              {flags.supplierRegistrationEnabled && (
                <button
                  type="button"
                  onClick={handleOpenSupplierRegister}
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: theme.borderColor,
                    color: theme.inkColor,
                  }}
                  className={`w-full sm:w-auto px-4 sm:px-5 py-3 ${theme.buttonRadius} border text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer whitespace-nowrap`}
                >
                  <Truck className="w-4 h-4 shrink-0" style={{ color: theme.accentText }} />
                  <span>{isEn ? 'Supplier / Raw Materials Account' : 'حساب مورّد / تاجر خامات'}</span>
                </button>
              )}

              <a
                href="#packages"
                className="inline-flex items-center justify-center sm:justify-start px-2 py-1.5 text-xs sm:text-sm font-black underline underline-offset-4 hover:opacity-80 cursor-pointer whitespace-nowrap"
                style={{ color: theme.accentText }}
              >
                {isEn ? 'Build your plan now' : 'فصّل اشتراكك بمزاجك'}
              </a>
            </div>

            {/* Quiet Unboxed Proof Line */}
            <div
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] sm:text-xs font-bold ${
                isCenteredHero || heroPlacement === 'hidden' ? 'justify-center' : ''
              }`}
              style={{ color: theme.mutedColor }}
            >
              <span>{isEn ? 'Modular tailor-made plans' : 'فصّل اشتراكك على قد احتياجك'}</span>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>{isEn ? 'Personal Profile Free Forever' : 'الأساسي وصفحتك مجاناً للأبد'}</span>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>{isEn ? 'Launch Offer: All Packages Free' : 'عرض الإطلاق: كل الباقات مجاناً لفترة محدودة'}</span>
            </div>
          </div>

          {/* Dominant 16:9 Architectural Studio Visual (Hidden when placement is 'behind' or 'hidden') */}
          {heroPlacement !== 'behind' && heroPlacement !== 'hidden' && (
            <div className={isCenteredHero ? 'w-full max-w-5xl' : 'lg:col-span-6 flex'}>
              <div
                style={{
                  backgroundColor: theme.surfaceBg,
                  borderColor: theme.borderColor,
                }}
                className={`landing-3d-card relative w-full ${theme.cardRadius} ${
                  isSwissHero ? 'border-2' : 'border'
                } ${theme.cardShadow} overflow-hidden min-h-[280px] sm:min-h-[380px] lg:min-h-[430px] flex flex-col`}
              >
                {!heroImgFailed ? (
                  <img
                    src={heroImageSrc}
                    alt={isEn ? 'Al-Shamsawiya Handmade Craft Studio & Workshop' : 'استوديو وورشة الشمساوية للحرف اليدوية'}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    style={{
                      opacity: heroBackdropOpacity / 100,
                      filter: heroBlurAmount > 0 ? `blur(${heroBlurAmount}px)` : undefined,
                    }}
                    className="w-full h-full object-cover flex-1"
                  />
                ) : (
                  <div
                    style={{ backgroundColor: theme.softSurfaceBg }}
                    className="w-full h-full flex-1 flex flex-col items-center justify-center p-8 gap-3"
                  >
                    <AlShamsFalconEmblem className="w-16 h-16" />
                    <p className="text-sm font-black">
                      {isEn ? 'Al-Shamsawiya Studio & Platform' : 'استوديو ومنظومة الشمساوية'}
                    </p>
                  </div>
                )}

                {/* Subtle bottom editorial caption scrim */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 text-white flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-amber-300">
                      {isEn ? 'Complete Operating Suite for Artisans & Suppliers' : 'بيئة عمل متكاملة للحرفي والمورد'}
                    </p>
                    <p className="text-sm sm:text-base font-black">
                      {isEn
                        ? 'From the first gram of raw material to customer delivery & net profit'
                        : 'من أول جرام خامة حتى استلام العميل وتحصيل الربح الصافي'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Optional Smart Video Showcase Block (Controlled by Super Admin) */}
        {parsedHeroVideo && (
          <div className="relative z-10 max-w-5xl mx-auto mt-10">
            <div
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className={`${theme.cardRadius} border ${theme.cardShadow} overflow-hidden`}
            >
              {design?.heroVideo?.title && (
                <div
                  style={{ borderColor: theme.borderColor }}
                  className="px-4 py-3 border-b flex items-center justify-between gap-2"
                >
                  <span className="text-xs sm:text-sm font-black">{design.heroVideo.title}</span>
                  <span
                    style={{ backgroundColor: theme.accentSoftBg, color: theme.accentText }}
                    className="px-2.5 py-0.5 rounded-lg text-[10px] font-black"
                  >
                    فيديو تعريفي
                  </span>
                </div>
              )}
              <div className="aspect-video w-full bg-black">
                {parsedHeroVideo.type === 'video' ? (
                  <video
                    src={parsedHeroVideo.src}
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <iframe
                    src={parsedHeroVideo.src}
                    title={design?.heroVideo?.title || 'فيديو منظومة الشمساوية'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Full-Width 4-Column Quantitative Strip Below Hero Split */}
        <div
          className="relative z-10 max-w-7xl mx-auto mt-8 sm:mt-12 pt-6 sm:pt-8 border-t grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6"
          style={{ borderColor: theme.borderColor }}
        >
          {(isEn
            ? [
                { num: `${storefrontThemesCount}`, label: 'Ready Global Storefront Themes (Growing Automatically)' },
                { num: '7', label: 'Integrated Suites: ERP · POS · FCA · CRM · HR · AI · Cloud' },
                { num: 'Free', label: 'Core Package + Personal Profile Free Forever' },
                { num: '100%', label: 'Works Seamlessly Online in the Cloud & Offline' },
              ]
            : [
                { num: `${storefrontThemesCount}`, label: 'سمات متجر عالمية جاهزة (تزيد تلقائياً)' },
                { num: '7', label: 'أنظمة مدمجة: ERP · POS · FCA · CRM · HR · AI · Cloud' },
                { num: 'مجاناً', label: 'الباقة الأساسية + صفحتي الشخصية مجانية للأبد' },
                { num: '100%', label: 'يعمل أونلاين سحابياً وأوفلاين بدون إنترنت' },
              ]
          ).map((kpi, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: theme.surfaceBg,
                borderColor: theme.borderColor,
              }}
              className={`p-3.5 sm:p-4 ${theme.cardRadius} border space-y-1 transition-colors`}
            >
              <p
                style={{ color: theme.accentText }}
                className="text-xl sm:text-3xl font-black font-mono tabular-nums leading-none"
              >
                {kpi.num}
              </p>
              <p style={{ color: theme.mutedColor }} className="text-[11px] sm:text-xs font-bold leading-relaxed">
                {kpi.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Section 01 — Interactive Live Systems Explorer (Artisans & Suppliers) */}
      {isLandingSectionVisible('landing-systems') && (
        <div id="landing-systems">
          <LandingSystemsExplorerSection
            theme={theme}
            isEn={isEn}
            onStartArtisan={onOpenRegister}
            onStartSupplier={handleOpenSupplierRegister}
          />
        </div>
      )}

      {/* 4. Section 02 — Asymmetric Visual Editorial Showcase (Artisans + Suppliers) */}
      {isLandingSectionVisible('landing-markets') && (
      <section id="landing-markets" className="py-12 sm:py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-black tracking-wide" style={{ color: theme.accentText }}>
              {isEn ? '02 · Two Connected Worlds in One Ecosystem' : '02 · عالمين متصلين في منظومة واحدة'}
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="text-2xl sm:text-4xl font-black tracking-tight leading-[1.2]"
            >
              {isEn
                ? 'Real Value for the Artisan, the Supplier, and the Buyer'
                : 'منفعة حقيقية للفنان، وللمورد، وللمشتري'}
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            {/* Wide Card: Artisans & Personal Page + Global Store */}
            <div
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className={`group lg:col-span-7 ${theme.cardRadius} border ${theme.cardShadow} overflow-hidden flex flex-col`}
            >
              <div className="aspect-[16/10] w-full overflow-hidden">
                {!galleryImgFailed ? (
                  <img
                    src={galleryImageSrc}
                    alt={isEn ? 'Curated Handmade Craft Gallery' : 'معرض مشغولات يدوية راقية'}
                    referrerPolicy="no-referrer"
                    onError={() => setGalleryImgFailed(true)}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                ) : (
                  <div style={{ backgroundColor: theme.softSurfaceBg }} className="w-full h-full" />
                )}
              </div>
              <div className="p-5 sm:p-7 flex-1 flex flex-col gap-3">
                <p className="text-xs font-black" style={{ color: theme.accentText }}>
                  {isEn ? 'For Artisans & Handmade Workshops' : 'للفنانين وأصحاب الورش اليدوية'}
                </p>
                <h3 style={{ textWrap: 'balance' }} className="text-lg sm:text-2xl font-black leading-snug">
                  {isEn
                    ? 'Your Free Personal Profile + Global Storefront + Profit-Protecting Cost Calculator'
                    : 'صفحتك الشخصية المجانية + متجرك العالمي + حاسبة تكاليف تحمي ربحك'}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
                  {isEn
                    ? 'Start immediately with your Personal Profile to showcase your craft level, story, and portfolio — and transform your workshop into a structured brand with an independent storefront, animated banners, coupons, and offers.'
                    : 'ابدأ فوراً بصفحتك الشخصية لتحديد مستواك وعرض أعمالك ومشاركاتك التدريبية، وحوّل ورشتك إلى براند منظم بمتجر مستقل وبانرات متحركة وأكواد خصم وعروض قبل وبعد.'}
                </p>
                <div className="mt-auto pt-4 border-t" style={{ borderColor: theme.borderColor }}>
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    style={{ color: theme.accentText }}
                    className="text-xs sm:text-sm font-black inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <span>{isEn ? 'Start Your Workshop Account Free' : 'ابدأ حساب الورشة مجاناً'}</span>
                    <DirectionalArrow className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Companion Card: Suppliers & Raw Materials ERP/POS */}
            <div
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className={`group lg:col-span-5 ${theme.cardRadius} border ${theme.cardShadow} overflow-hidden flex flex-col`}
            >
              <div className="aspect-[16/10] lg:aspect-[4/3] w-full overflow-hidden">
                {!supplierImgFailed ? (
                  <img
                    src={supplierImageSrc}
                    alt={isEn ? 'Raw Materials Supplier Warehouse & Showroom' : 'معرض ومخزن موردي خامات الحرف'}
                    referrerPolicy="no-referrer"
                    onError={() => setSupplierImgFailed(true)}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                ) : (
                  <div style={{ backgroundColor: theme.softSurfaceBg }} className="w-full h-full" />
                )}
              </div>
              <div className="p-5 sm:p-7 flex-1 flex flex-col gap-3">
                <p className="text-xs font-black" style={{ color: theme.accentText }}>
                  {isEn ? 'For Raw Material Suppliers & Factories' : 'لموردي وتجار ومصانع الخامات'}
                </p>
                <h3 style={{ textWrap: 'balance' }} className="text-lg sm:text-xl font-black leading-snug">
                  {isEn
                    ? 'Central Warehouse + Branches + Fast POS + B2B Wholesale Store'
                    : 'مخزن مركزي + فروع + كاشير POS سريع + متجر جملة B2B'}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
                  {isEn
                    ? 'Connect every branch and high-speed checkout terminal with an automatic wholesale/retail catalog and reach thousands of active workshops directly.'
                    : 'اربط كل فروعك وكاشير المبيعات السريع مع كتالوج جملة وقطاعي بشرائح أسعار أوتوماتيكية وتواصل مباشر مع آلاف الورش.'}
                </p>
                <div className="mt-auto pt-4 border-t" style={{ borderColor: theme.borderColor }}>
                  <button
                    type="button"
                    onClick={handleOpenSupplierRegister}
                    style={{ color: theme.accentText }}
                    className="text-xs sm:text-sm font-black inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <span>{isEn ? 'Open Your Supplier Portal Free' : 'افتح بوابة المورد مجاناً'}</span>
                    <DirectionalArrow className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 5. Section 03 — Build Your Own Plan (فصّل اشتراكك بمزاجك + Free Launch Offer) */}
      {isLandingSectionVisible('landing-packages') && (
      <div id="landing-packages">
      <section
        id="packages"
        className="py-12 sm:py-16 px-4 sm:px-6 border-y"
        style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
      >
        <div className="max-w-6xl mx-auto space-y-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-black flex items-center gap-1.5" style={{ color: theme.accentText }}>
                <Sliders className="w-4 h-4" />
                <span>
                  {isEn
                    ? '03 · Build Your Own Plan — Flexible Modular Subscriptions'
                    : '03 · اشتراكك بمزاجك — فصّل المنظومة على قد شغلك واحتياجاتك'}
                </span>
              </p>
              <h2 className="text-xl sm:text-3xl font-black tracking-tight leading-snug">
                {isEn
                  ? 'Never Pay for Tools You Don’t Use — Tailor Your Plan Module by Module'
                  : 'مش مجبر تدفع في حاجة مش محتاجها.. فصّل اشتراكك بمزاجك!'}
              </h2>
              <p className="text-xs sm:text-sm font-semibold leading-relaxed" style={{ color: theme.mutedColor }}>
                {isEn
                  ? 'Start with the Core Package + your Personal Profile free forever. From «My Subscriptions», toggle only the modules you need (Storefront only, Costing & Stock, Shamousa alone or with Saqr, or the full suite) — and switch anytime without losing a single record. During launch, every package is completely free for a limited time!'
                  : 'الباقة الأساسية وصفحتك الشخصية مجاناً للأبد، ومن جوه «اشتراكاتي» تقدر تفتح اللي تحتاجه بس (متجر بس، حاسبة ومخزن بس، شموسة لوحدها أو مع صقر، أو المنظومة كلها) وتبدّل في أي وقت من غير ما تضيع أي بيانات — وحالياً كل الباقات مجاناً بالكامل لفترة محدودة!'}
              </p>
            </div>

            {/* Track Switcher (Artisan vs Supplier) */}
            <div
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className={`inline-flex p-1 ${theme.buttonRadius} border self-start lg:self-auto shrink-0`}
            >
              <button
                type="button"
                onClick={() => setPkgPreviewTrack('artisan')}
                style={
                  pkgPreviewTrack === 'artisan'
                    ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                    : { color: theme.inkColor }
                }
                className={`px-3.5 py-2 ${theme.buttonRadius} text-xs font-black transition cursor-pointer whitespace-nowrap`}
              >
                {isEn ? 'Artisan / Workshop' : 'فنان / صاحب ورشة'}
              </button>
              <button
                type="button"
                onClick={() => setPkgPreviewTrack('supplier')}
                style={
                  pkgPreviewTrack === 'supplier'
                    ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                    : { color: theme.inkColor }
                }
                className={`px-3.5 py-2 ${theme.buttonRadius} text-xs font-black transition cursor-pointer whitespace-nowrap`}
              >
                {isEn ? 'Raw Materials Supplier' : 'مورّد / تاجر خامات'}
              </button>
            </div>
          </div>

          {/* Interactive Try-It-Now Package Builder Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subscriptionPackages.map((pkg) => {
              const pkgEn = isEn ? getLandingPackageCopyEn(pkg.id, storefrontThemesCount) : null;
              const isSupTrack = pkgPreviewTrack === 'supplier';
              const titleText = pkgEn
                ? pkgEn.title
                : isSupTrack && pkg.supplierTitleAr
                ? pkg.supplierTitleAr
                : pkg.titleAr;
              const taglineText = pkgEn
                ? pkgEn.tagline
                : isSupTrack && pkg.supplierTaglineAr
                ? pkg.supplierTaglineAr
                : pkg.taglineAr;
              const highlightItems = pkgEn
                ? pkgEn.highlights
                : (isSupTrack ? pkg.highlightsSupplier : pkg.highlightsArtisan).slice(0, 3);
              const isDemoPicked = pkg.isAlwaysFree || demoSelectedPkgIds.includes(pkg.id);

              const handleToggleDemo = () => {
                if (pkg.isAlwaysFree) return;
                setDemoSelectedPkgIds((prev) =>
                  prev.includes(pkg.id) ? prev.filter((id) => id !== pkg.id) : [...prev, pkg.id]
                );
              };

              return (
                <div
                  key={pkg.id}
                  onClick={handleToggleDemo}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleDemo();
                    }
                  }}
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: isDemoPicked ? theme.accentBg : theme.borderColor,
                  }}
                  className={`${theme.cardRadius} border ${theme.cardShadow} p-5 flex flex-col justify-between gap-4 transition-all duration-150 ${
                    pkg.isAlwaysFree ? 'cursor-default' : 'cursor-pointer hover:-translate-y-0.5'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold">
                          <span style={{ color: theme.mutedColor }}>
                            {isEn
                              ? pkg.order === 0
                                ? 'Core Package'
                                : `Module ${pkg.order}`
                              : pkg.order === 0
                              ? 'الباقة الأساسية'
                              : `باقة ${pkg.order}`}
                          </span>
                          <span aria-hidden="true" style={{ color: theme.mutedColor }}>·</span>
                          <span style={{ color: pkg.isAlwaysFree ? '#059669' : theme.accentText }} className="font-black">
                            {isEn
                              ? pkg.isAlwaysFree
                                ? 'Free Forever'
                                : 'Free for a Limited Time'
                              : pkg.isAlwaysFree
                              ? 'مجانية للأبد'
                              : 'مجاناً لفترة محدودة'}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-black leading-snug">{titleText}</h3>
                      </div>

                      <span
                        style={
                          isDemoPicked
                            ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                            : { backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.mutedColor }
                        }
                        className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition"
                        aria-hidden="true"
                      >
                        <Check className={`w-4 h-4 ${isDemoPicked ? 'opacity-100' : 'opacity-25'}`} />
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: theme.mutedColor }}>
                      {taglineText}
                    </p>
                    <ul className="space-y-1.5 pt-2.5 border-t" style={{ borderColor: theme.borderColor }}>
                      {highlightItems.map((item, idx) => (
                        <li key={idx} className="text-xs flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t flex items-center justify-between font-mono tabular-nums text-xs" style={{ borderColor: theme.borderColor }}>
                    {pkg.isAlwaysFree ? (
                      <span className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-sans">
                        <User className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Personal Profile Free' : 'صفحتك الشخصية مجاناً'}</span>
                      </span>
                    ) : (
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-sans font-black" style={{ color: theme.accentText }}>
                          {isEn ? 'Free Now' : 'مجاناً لفترة محدودة'}
                        </span>
                        <span className="line-through opacity-60 text-[11px]" style={{ color: theme.mutedColor }}>
                          {pkg.monthlyPriceEgp} {isEn ? 'EGP/mo' : 'ج.م/شهر'}
                        </span>
                      </div>
                    )}
                    <span
                      className="text-[11px] font-sans font-black"
                      style={{ color: isDemoPicked ? theme.accentText : theme.mutedColor }}
                    >
                      {pkg.isAlwaysFree
                        ? isEn ? 'Included' : 'مفعّلة دايماً'
                        : isDemoPicked
                        ? isEn ? 'Selected ✓' : 'في تفصيلتك ✓'
                        : isEn ? '+ Add' : '+ أضفها'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Summary Bar for Visitor's Custom-Built Plan */}
          {(() => {
            const activeCount = new Set(['core_free', ...demoSelectedPkgIds]).size;
            const regularSum = subscriptionPackages
              .filter((p) => !p.isAlwaysFree && demoSelectedPkgIds.includes(p.id))
              .reduce((acc, p) => acc + p.monthlyPriceEgp, 0);
            return (
              <div
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                className={`${theme.cardRadius} border ${theme.cardShadow} p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                    <Crown className="w-4 h-4 shrink-0" style={{ color: theme.accentText }} />
                    <span>
                      {isEn
                        ? `Your Custom Plan Preview: ${activeCount} of ${subscriptionPackages.length} modules`
                        : `تفصيلتك الحالية: اخترت ${activeCount} من ${subscriptionPackages.length} باقات`}
                    </span>
                    <span aria-hidden="true" style={{ color: theme.mutedColor }}>·</span>
                    <span className="font-sans font-black" style={{ color: theme.accentText }}>
                      {isEn ? 'Free for a Limited Time' : 'اشترك الآن مجاناً لفترة محدودة'}
                    </span>
                    {regularSum > 0 && (
                      <span className="font-mono tabular-nums line-through text-[11px]" style={{ color: theme.mutedColor }}>
                        {regularSum.toLocaleString('ar-EG')} {isEn ? 'EGP/mo' : 'ج.م/شهر'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs" style={{ color: theme.mutedColor }}>
                    {isEn
                      ? 'Add or remove any module anytime inside «My Subscriptions» — your data always stays safe and synced.'
                      : 'اضغط على أي باقة فوق وجرّب تفصيلتك — وتقدر تزوّد أو تقلّل من جوه «اشتراكاتي» في أي وقت من غير ما تخسر أي بيان.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDemoSelectedPkgIds(subscriptionPackages.map((p) => p.id))}
                    style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                    className={`px-3.5 py-2.5 ${theme.buttonRadius} border text-xs font-black cursor-pointer hover:opacity-90 whitespace-nowrap`}
                  >
                    {isEn ? 'Select All Free' : 'اختيار كل الباقات مجاناً'}
                  </button>
                  <button
                    type="button"
                    onClick={pkgPreviewTrack === 'supplier' ? handleOpenSupplierRegister : onOpenRegister}
                    style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                    className={`px-5 py-2.5 ${theme.buttonRadius} text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 whitespace-nowrap`}
                  >
                    <span>
                      {isEn
                        ? 'Start Free with This Plan'
                        : pkgPreviewTrack === 'supplier'
                        ? 'افتح حساب المورد بالباقات دي مجاناً'
                        : 'ابدأ مجاناً بالباقات اللي فصّلتها'}
                    </span>
                    <DirectionalArrow className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </section>
      </div>
      )}

      {/* 6. Section 04 — Live Real Marketplace & Verified Suppliers */}
      {isLandingSectionVisible('landing-markets') && marketsLoaded && (liveProducts.length > 0 || liveSuppliers.length > 0) && (
        <section className="py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-black" style={{ color: theme.accentText }}>
                  {isEn ? '04 · Live from Al-Shamsawiya Stores' : '04 · مباشر من متاجر الشمساوية'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-black">
                  {isEn
                    ? 'Real Handmade Pieces & Verified Suppliers Live Today'
                    : 'قطع وموردون حقيقيون يعملون على المنظومة الآن'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {flags.artisanMarketplaceEnabled && onOpenMarketplace && (
                  <button
                    type="button"
                    onClick={onOpenMarketplace}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                    className={`px-4 py-2 ${theme.buttonRadius} border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" style={{ color: theme.accentText }} />
                    <span>{isEn ? 'Browse Handmade Market' : 'تصفح سوق المشغولات'}</span>
                  </button>
                )}
                {flags.suppliersMarketplaceEnabled && onOpenSuppliersMarket && (
                  <button
                    type="button"
                    onClick={onOpenSuppliersMarket}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                    className={`px-4 py-2 ${theme.buttonRadius} border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer`}
                  >
                    <Store className="w-3.5 h-3.5" style={{ color: theme.accentText }} />
                    <span>{isEn ? 'Suppliers Market' : 'سوق الموردين'}</span>
                  </button>
                )}
              </div>
            </div>

            {liveProducts.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {liveProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => (onOpenStore && p.store_slug ? onOpenStore(p.store_slug) : onOpenMarketplace?.())}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    className={`${isEn ? 'text-left' : 'text-right'} ${theme.cardRadius} border ${theme.cardShadow} overflow-hidden hover:-translate-y-0.5 transition cursor-pointer flex flex-col`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden" style={{ backgroundColor: theme.softSurfaceBg }}>
                      <img
                        src={p.image_url || '/alshams_falcon_emblem.png'}
                        alt={p.product_name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 space-y-1">
                      {marketBuilderConfig.showWorkshopOnCards && (
                        <p className="text-[11px] truncate" style={{ color: theme.mutedColor }}>
                          {p.brand_name}{' '}
                          {p.craft_name
                            ? `· ${isEn ? localizeCraftTerm(p.craft_name, 'en') : p.craft_name}`
                            : ''}
                        </p>
                      )}
                      <h3 className="text-xs sm:text-sm font-black line-clamp-1">{p.product_name}</h3>
                      <p className="text-xs sm:text-sm font-mono font-black tabular-nums" style={{ color: theme.accentText }}>
                        {Number(p.store_price || p.retail_price || 0).toLocaleString(isEn ? 'en-US' : 'ar-EG')}{' '}
                        {isEn ? 'EGP' : 'ج.م'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {liveSuppliers.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                {liveSuppliers.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => (onOpenSupplierStore && s.store_slug ? onOpenSupplierStore(s.store_slug) : onOpenSuppliersMarket?.())}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    className={`p-3.5 ${theme.cardRadius} border flex items-center gap-3 ${isEn ? 'text-left' : 'text-right'} hover:opacity-90 cursor-pointer`}
                  >
                    <img
                      src={s.logo_url || '/default-store-icon.png'}
                      alt={s.brand_name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border"
                      style={{ borderColor: theme.borderColor }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">{s.brand_name}</p>
                      <p className="text-[11px] truncate" style={{ color: theme.mutedColor }}>
                        {isEn ? 'Verified Materials Supplier' : 'مورد خامات معتمد'}{' '}
                        {s.governorate ? `· ${s.governorate}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7. Section 05 — FAQ & Community Voice */}
      {isLandingSectionVisible('landing-faq') && (
      <section
        id="landing-faq"
        className="py-12 sm:py-16 px-4 sm:px-6 border-t"
        style={{ borderColor: theme.borderColor }}
      >
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-black" style={{ color: theme.accentText }}>
                {isEn ? '05 · Frequently Asked Questions' : '05 · أسئلة شائعة'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-black">
                {isEn ? 'Everything You Need to Know Before Starting' : 'كل ما تحتاج معرفته قبل البدء'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeedbackSuccess(false);
                setIsFeedbackOpen(true);
              }}
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
              className={`px-4 py-2 ${theme.buttonRadius} border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer`}
            >
              <MessageSquare className="w-3.5 h-3.5" style={{ color: theme.accentText }} />
              <span>{isEn ? 'Share Feedback or Ideas' : 'شاركنا رأيك أو اقتراحك'}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  className={`${theme.cardRadius} border overflow-hidden`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className={`w-full p-4 ${isEn ? 'text-left' : 'text-right'} flex items-center justify-between gap-3 cursor-pointer`}
                  >
                    <span className="text-xs sm:text-sm font-black">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0" style={{ color: theme.accentText }} />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" style={{ color: theme.mutedColor }} />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      className="px-4 pb-4 text-xs sm:text-sm leading-relaxed border-t pt-3"
                      style={{ color: theme.mutedColor, borderColor: theme.borderColor }}
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* 8. Quiet Editorial Footer */}
      <footer
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
        className="border-t pt-9 pb-24 sm:py-10 px-4 sm:px-6"
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <AlShamsBrandLogo maxWidth={112} maxHeight={28} className="h-7 w-auto object-contain" isDark={theme.isDarkTheme} />
            <span className="text-xs font-bold" style={{ color: theme.mutedColor }}>
              {isEn
                ? `© ${new Date().getFullYear()} Al-Shamsawiya Platform · All Rights Reserved`
                : `© ${new Date().getFullYear()} منظومة الشمساوية · جميع الحقوق محفوظة`}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                className="text-xs font-black hover:underline cursor-pointer"
                style={{ color: theme.inkColor }}
              >
                {isEn ? 'Our Story' : 'من نحن'}
              </button>
            )}
            <LanguageSwitcher />
            <button
              type="button"
              onClick={onOpenLogin}
              className="text-xs font-black hover:underline cursor-pointer"
              style={{ color: theme.accentText }}
            >
              {isEn ? 'Sign In' : 'تسجيل الدخول'}
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Side Systems Drawer (Artisans & Suppliers) */}
      <LandingSystemsDrawer
        isOpen={isSystemsDrawerOpen}
        onClose={() => setIsSystemsDrawerOpen(false)}
        theme={theme}
        isEn={isEn}
        onStartArtisan={onOpenRegister}
        onStartSupplier={handleOpenSupplierRegister}
        onOpenLogin={onOpenLogin}
        onOpenMarketplace={flags.artisanMarketplaceEnabled ? onOpenMarketplace : undefined}
        onOpenSuppliersMarket={flags.suppliersMarketplaceEnabled ? onOpenSuppliersMarket : undefined}
        onOpenAbout={onOpenAbout}
        onOpenPackages={() => {
          setShamousaLandingFilter(null);
          setTimeout(() => {
            document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' });
          }, 90);
        }}
        onToggleLanguage={handleQuickToggleLandingLang}
        onToggleTheme={onToggleTheme}
        onToggleAudio={!isPreview ? handleToggleLandingAudio : undefined}
        isAudioPlaying={isDrawerAudioPlaying}
      />

      {/* البوابة الترحيبية الافتتاحية (تفتح تلقائياً فقط على الرابط الأساسي / ولا تظهر أبداً على أي رابط فرعي) */}
      <AlShamsWelcomeGate
        isOpen={isWelcomeGateOpen && isExactRootLandingPath}
        isEn={isEn}
        onEnter={() => {
          try {
            sessionStorage.setItem('alshams_welcome_gate_session_done', 'true');
          } catch {}
          audioPlayerRef.current?.playTrack().catch(() => {});
        }}
        onClose={() => {
          try {
            sessionStorage.setItem('alshams_welcome_gate_session_done', 'true');
          } catch {}
          setIsWelcomeGateOpen(false);
        }}
      />

      {/* Community Feedback Modal */}
      {isFeedbackOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          dir={isRTL ? 'rtl' : 'ltr'}
          onClick={() => setIsFeedbackOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
            className={`w-full max-w-md ${theme.cardRadius} border p-5 space-y-4 shadow-2xl`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">
                {isEn ? 'Share Your Feedback or Idea with Al-Shamsawiya' : 'شاركنا رأيك أو اقتراحك في الشمساوية'}
              </h3>
              <button type="button" onClick={() => setIsFeedbackOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {feedbackSuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-sm font-black">
                  {isEn
                    ? 'Thank you! Your message has been sent to the Al-Shamsawiya team.'
                    : 'شكراً لك! وصلت رسالتك لفريق الشمساوية بنجاح.'}
                </p>
                <button
                  type="button"
                  onClick={() => setIsFeedbackOpen(false)}
                  style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                  className={`px-5 py-2 ${theme.buttonRadius} text-xs font-black cursor-pointer`}
                >
                  {isEn ? 'Close' : 'إغلاق'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-3">
                <input
                  type="text"
                  required
                  value={feedbackName}
                  onChange={(e) => setFeedbackName(e.target.value)}
                  placeholder={isEn ? 'Your Name *' : 'الاسم *'}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                  className={`w-full h-10 px-3 ${theme.buttonRadius} border text-xs font-bold`}
                />
                <input
                  type="text"
                  value={feedbackCraft}
                  onChange={(e) => setFeedbackCraft(e.target.value)}
                  placeholder={isEn ? 'Your craft or supply specialty (optional)' : 'حرفتك أو نشاط التوريد (اختياري)'}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                  className={`w-full h-10 px-3 ${theme.buttonRadius} border text-xs font-bold`}
                />
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFeedbackRating(star)}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= feedbackRating ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  required
                  rows={3}
                  value={feedbackMessage}
                  onChange={(e) => setFeedbackMessage(e.target.value)}
                  placeholder={isEn ? 'Write your feedback or suggestion here *' : 'اكتب ملاحظتك أو اقتراحك هنا *'}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                  className={`w-full p-3 ${theme.buttonRadius} border text-xs font-bold`}
                />
                <input
                  type="text"
                  value={feedbackContact}
                  onChange={(e) => setFeedbackContact(e.target.value)}
                  placeholder={isEn ? 'WhatsApp number or email (optional)' : 'رقم واتساب أو بريد للتواصل (اختياري)'}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                  className={`w-full h-10 px-3 ${theme.buttonRadius} border text-xs font-bold`}
                />
                <button
                  type="submit"
                  disabled={feedbackSubmitting}
                  style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                  className={`w-full py-2.5 ${theme.buttonRadius} text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? feedbackSubmitting
                        ? 'Sending...'
                        : 'Send Message'
                      : feedbackSubmitting
                      ? 'جاري الإرسال...'
                      : 'إرسال الرسالة'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* شموسة التفاعلية الأوفلاين لصفحة الهبوط — تظهر من أول دقيقة بدون استهلاك AI */}
      <ShamousaLandingWidget
        activeFilter={shamousaLandingFilter}
        onApplyFilter={setShamousaLandingFilter}
        onNavigateAction={(action) => {
          if (action === 'register_supplier') handleOpenSupplierRegister();
          else if (action === 'open_marketplace') onOpenMarketplace?.();
          else if (action === 'open_suppliers_market') onOpenSuppliersMarket?.();
          else if (action === 'open_login') onOpenLogin();
          else onOpenRegister();
        }}
        isPreview={isPreview}
      />
    </div>
  );
};
