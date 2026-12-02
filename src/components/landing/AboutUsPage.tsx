import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Compass,
  Copy,
  HandHeart,
  Layers,
  MessageSquareHeart,
  Share2,
  Sliders,
  Sparkles,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AlShamsBrandIcon,
  AlShamsBrandLogo,
  falconAvatarImg,
  shamousaAvatarImg,
} from '../brand/BrandAssets';
import { SharedLandingTopBar, useSharedLandingTheme } from './SharedLandingTopBar';
import { ShamousaFunnelContext, ShamousaLandingWidget } from './ShamousaLandingWidget';
import { EmbeddedSocialMediaCard } from '../common/EmbeddedSocialMediaCard';
import { trackAnalyticsEvent } from '../../services/analyticsTrackingService';
import {
  AboutCustomSection,
  AboutEmbeddedVideoItem,
  AboutPageCmsConfig,
  DEFAULT_ABOUT_PAGE_CMS,
  getStoredLandingCmsConfig,
  resolveAboutSectionOrder,
} from '../../types/landingCms';
import { syncPlatformSettingsFromCloud } from '../../services/marketplaceCartService';
import { ensureThemeFontsLoaded } from '../../lib/themeFonts';
import {
  buildFunnelInvitationCopy,
  buildPersonalizedShareMessage,
  buildStandaloneFunnelUrl,
  captureReferralCodeFromCurrentUrl,
  captureReferrerNameFromCurrentUrl,
} from '../../data/packageFunnels';

interface AboutUsPageProps {
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  onJoinFamily: () => void;
  onJoinSupplier: () => void;
  onOpenLogin: () => void;
  onOpenMarket: () => void;
  onOpenSuppliersMarket: () => void;
  onOpenFreeCalculator: () => void;
  onOpenFunnelPath: (path: string) => void;
  onGoHome: () => void;
}

const SLIDE_IN = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.1 },
  transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] as const },
};

/** Small, tasteful inline CTA button placed quietly at the end of a chapter */
const InlineStoryCta: React.FC<{
  label: string;
  onClick: () => void;
  accentColor: string;
}> = ({ label, onClick, accentColor }) => (
  <button
    type="button"
    onClick={onClick}
    style={{ backgroundColor: accentColor }}
    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-black hover:brightness-110 transition active:scale-[0.98] shadow-xs cursor-pointer"
  >
    <span>{label}</span>
    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
  </button>
);

/** Renders interactive embedded videos (YouTube / Facebook / Instagram / TikTok / Vimeo / MP4) above or below chapter text */
const SectionVideosSlot: React.FC<{
  videos?: AboutEmbeddedVideoItem[];
  position: 'above' | 'below';
}> = ({ videos, position }) => {
  const filtered = (videos || []).filter(
    (v) => v && v.url && v.url.trim().length > 4 && (v.position || 'below') === position
  );
  if (filtered.length === 0) return null;
  return (
    <div className={`grid grid-cols-1 ${filtered.length > 1 ? 'md:grid-cols-2' : ''} gap-4 my-4`}>
      {filtered.map((vid) => (
        <EmbeddedSocialMediaCard
          key={vid.id}
          title={vid.title || 'فيديو من حكاية الشمساوية'}
          url={vid.url}
          compact={true}
        />
      ))}
    </div>
  );
};

/** Responsive multi-photo gallery slot with click-to-zoom lightbox */
const SectionPhotoGallery: React.FC<{
  urls?: string[];
  onZoom: (url: string) => void;
  darkSection?: boolean;
}> = ({ urls, onZoom, darkSection = false }) => {
  const clean = (urls || []).filter((u) => typeof u === 'string' && u.trim().length > 0);
  if (clean.length === 0) return null;
  const colsClass =
    clean.length === 1
      ? 'grid-cols-1 max-w-2xl'
      : clean.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-2 md:grid-cols-3';
  return (
    <div className={`grid ${colsClass} gap-3.5 my-4`}>
      {clean.map((url, idx) => (
        <button
          key={`${url.slice(0, 32)}_${idx}`}
          type="button"
          onClick={() => onZoom(url)}
          className={`group rounded-2xl overflow-hidden border transition cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
            darkSection
              ? 'border-[#F3EBD9]/25 bg-[#101E3A]'
              : 'border-[#DFD2BA] dark:border-[#243963] bg-white dark:bg-[#0F1B33]'
          }`}
        >
          <img
            src={url}
            alt={`صورة من حكاية الشمساوية ${idx + 1}`}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="w-full aspect-[4/3] object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>
      ))}
    </div>
  );
};

/** Clickable collapsible chapter bar — collapses BOTH text and photo (except Founder portrait!) */
const CollapsibleChapterHeader: React.FC<{
  eyebrow?: string;
  title: string;
  titleHighlight?: string;
  isOpen: boolean;
  onToggle: () => void;
  darkSection?: boolean;
  isDarkMode?: boolean;
  headingFont: string;
  headingWeight: number;
  headlineColor: string;
  accentColor: string;
}> = ({
  eyebrow,
  title,
  titleHighlight,
  isOpen,
  onToggle,
  darkSection = false,
  isDarkMode = false,
  headingFont,
  headingWeight,
  headlineColor,
  accentColor,
}) => {
  const effectiveDark = darkSection || isDarkMode;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className={`w-full text-right flex items-center justify-between gap-4 py-2 group cursor-pointer rounded-2xl transition ${
        effectiveDark ? 'hover:bg-white/5 px-3 -mx-3' : 'hover:bg-black/[0.03] px-3 -mx-3'
      }`}
    >
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <p className="text-xs font-black tracking-wide" style={{ color: accentColor }}>
            {eyebrow}
          </p>
        )}
        <h2
          style={{
            fontFamily: headingFont,
            fontWeight: headingWeight,
            color: effectiveDark ? '#FAF6EE' : headlineColor,
          }}
          className="text-xl sm:text-2xl lg:text-[1.7rem] leading-snug"
        >
          {title}{' '}
          {titleHighlight && <span style={{ color: accentColor }}>{titleHighlight}</span>}
        </h2>
      </div>
      <span
        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-all ${
          effectiveDark
            ? 'bg-[#101E3A] border-[#F3EBD9]/25 text-[#FBBF24]'
            : 'bg-white/90 border-[#D8CBB3] text-[#0B152B] group-hover:border-[#EA580C]'
        }`}
        title={isOpen ? 'إغلاق الفقرة' : 'فتح الفقرة'}
      >
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
        />
      </span>
    </button>
  );
};

export const AboutUsPage: React.FC<AboutUsPageProps> = ({
  isDarkMode = false,
  onToggleTheme,
  onJoinFamily,
  onJoinSupplier,
  onOpenLogin,
  onOpenMarket,
  onOpenSuppliersMarket,
  onOpenFreeCalculator,
  onOpenFunnelPath,
  onGoHome,
}) => {
  const { theme, headingFont: globalHeadingFont, bodyFont: globalBodyFont, headingWeight } =
    useSharedLandingTheme(isDarkMode);

  const [aboutCfg, setAboutCfg] = useState<AboutPageCmsConfig>(
    () => getStoredLandingCmsConfig().aboutPageConfig || DEFAULT_ABOUT_PAGE_CMS
  );

  // All chapters start open by default (or respect Super Admin defaultOpen); clicking any chapter arrow cleanly collapses/expands it
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({
    origin: aboutCfg.origin.defaultOpen !== false,
    founder: aboutCfg.founder.defaultOpen !== false,
    tygos: aboutCfg.tygos.defaultOpen !== false,
    familyHeart: aboutCfg.familyHeart.defaultOpen !== false,
    ecosystem: aboutCfg.ecosystem.defaultOpen !== false,
    vision: aboutCfg.vision.defaultOpen !== false,
  });
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const visibleSectionIds = useMemo(() => {
    const hidden = new Set(aboutCfg.hiddenSectionIds || []);
    return resolveAboutSectionOrder(aboutCfg).filter((id) => !hidden.has(id));
  }, [aboutCfg]);

  const customSectionsMap = useMemo(() => {
    const map = new Map<string, AboutCustomSection>();
    for (const sec of aboutCfg.customSections || []) {
      if (sec?.id) map.set(sec.id, sec);
    }
    return map;
  }, [aboutCfg.customSections]);

  const isChapterOpen = (id: string, defaultOpen = true): boolean => {
    if (id in openChapters) return Boolean(openChapters[id]);
    return defaultOpen !== false;
  };

  const refCode = useMemo(() => captureReferralCodeFromCurrentUrl(), []);
  const referrerName = useMemo(() => captureReferrerNameFromCurrentUrl(), []);
  const hasRealMemberReferral = Boolean(refCode || referrerName);
  const inviteBanner = useMemo(
    () =>
      buildFunnelInvitationCopy({
        packageTitle: 'عيلة الشمساوية',
        isAbout: true,
        refCode,
        referrerName,
      }),
    [refCode, referrerName]
  );

  const shareUrl = useMemo(
    () => buildStandaloneFunnelUrl('about', refCode, undefined, referrerName),
    [refCode, referrerName]
  );

  useEffect(() => {
    ensureThemeFontsLoaded();
    const refreshFromCms = () => {
      const next = getStoredLandingCmsConfig().aboutPageConfig || DEFAULT_ABOUT_PAGE_CMS;
      setAboutCfg(next);
    };
    window.addEventListener('alshams_landing_cms_updated', refreshFromCms);
    void syncPlatformSettingsFromCloud().then(() => refreshFromCms());
    return () => {
      window.removeEventListener('alshams_landing_cms_updated', refreshFromCms);
    };
  }, []);

  useEffect(() => {
    document.title = aboutCfg.og.title || 'حكاية الشمساوية — عيلة كلنا في ضهر بعض';
    window.scrollTo({ top: 0, behavior: 'auto' });
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: 'standalone:about',
      targetLabel: 'حكاية الشمساوية',
      eventType: 'funnel_view',
      refCode: refCode || undefined,
    });
  }, [aboutCfg.og.title, refCode]);

  const toggleChapter = (id: string, defaultOpen = true) => {
    setOpenChapters((prev) => ({
      ...prev,
      [id]: !(id in prev ? prev[id] : defaultOpen !== false),
    }));
  };

  const handleCopyAboutLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      trackAnalyticsEvent({
        targetType: 'funnel',
        targetKey: 'standalone:about',
        targetLabel: 'حكاية الشمساوية',
        eventType: 'share_click',
        refCode: refCode || undefined,
      });
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {}
  };

  const handleShareAboutLink = async () => {
    const shareText = buildPersonalizedShareMessage({
      packageTitle: 'عيلة الشمساوية',
      url: shareUrl,
      isAbout: true,
      refCode,
      referrerName,
    });
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: 'standalone:about',
      targetLabel: 'حكاية الشمساوية',
      eventType: 'share_click',
      refCode: refCode || undefined,
    });
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: aboutCfg.og.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    void handleCopyAboutLink();
  };

  const handleJoinFamilyTracked = () => {
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: 'standalone:about',
      targetLabel: 'حكاية الشمساوية',
      eventType: 'funnel_cta_click',
      refCode: refCode || undefined,
    });
    onJoinFamily();
  };

  const aboutShamousaContext: ShamousaFunnelContext = useMemo(
    () => ({
      key: 'standalone:about',
      titleAr: 'حكاية الشمساوية',
      shortLabelAr: 'عيلة الشمساوية',
      role: 'artisan',
      packageId: 'core_free',
      ctaLabelAr: aboutCfg.hero.ctaLabel || 'خليك جزء من الحكاية',
      subheadlineAr: aboutCfg.hero.captionQuote,
      highlightsAr: [
        'سوق الشمساوية لعرض منتجات الفنانين والورش والوصول للعملاء',
        'سوق الموردين لتوفير الخامات واحتياجات الورش والفنانين',
        'طبلية العيلة لتبادل الخبرات والأفكار والمساندة الحقيقية',
        'صقر الشمساوية وشموسة وأدوات الإدارة والتطوير لتنظيم شغلك',
      ],
      storyAr:
        'بدأت حكايتنا من الشمس كرافت سنة 2019، وأسسنا تايجوس كشركتنا التقنية لاستكمال رؤيتنا في خدمة الحرفيين والورش والموردين وبناء عيلة حقيقية كلنا فيها في ضهر بعض.',
      problemPointsAr: [],
    }),
    [aboutCfg.hero.captionQuote, aboutCfg.hero.ctaLabel]
  );

  const ecosystemUnits = [
    {
      id: 'market',
      title: 'سوق الشمساوية',
      desc: 'المساحة اللي بتجمع الفنانين وأصحاب الورش لعرض منتجاتهم والوصول للعملاء.',
      visualType: 'icon' as const,
      icon: Store,
      actionLabel: 'تصفح السوق',
      onClick: onOpenMarket,
    },
    {
      id: 'suppliers',
      title: 'سوق الموردين',
      desc: 'مكان يجمع الموردين والخامات واحتياجات الفنانين والورش.',
      visualType: 'icon' as const,
      icon: Truck,
      actionLabel: 'استكشف الموردين',
      onClick: onOpenSuppliersMarket,
    },
    {
      id: 'stores',
      title: 'المتاجر والكتالوجات الشخصية',
      desc: 'مساحة مستقلة لكل فنان أو ورشة أو مورد لعرض المنتجات وتنظيم الحضور التجاري.',
      visualType: 'icon' as const,
      icon: Layers,
      actionLabel: 'تعرّف على المتاجر',
      onClick: () => onOpenFunnelPath('/go/artisan/store'),
    },
    {
      id: 'community',
      title: 'طبلية العيلة',
      desc: 'مساحة اجتماعية لتبادل الخبرات والأفكار والمعرفة والتواصل بين أفراد المجتمع.',
      visualType: 'icon' as const,
      icon: MessageSquareHeart,
      actionLabel: 'انضم للعيلة',
      onClick: handleJoinFamilyTracked,
    },
    {
      id: 'falcon',
      title: 'صقر الشمساوية',
      desc: 'المساعد الذكي اللي بيساعد الفنان في تحليل منتجاته وفهم تكلفتها وأبعادها.',
      visualType: 'asset' as const,
      assetSrc: falconAvatarImg,
      assetAlt: 'صقر الشمساوية',
      actionLabel: 'تعرّف على صقر',
      onClick: () => onOpenFunnelPath('/go/falcon'),
    },
    {
      id: 'shamousa',
      title: 'شموسة',
      desc: 'المساعدة الذكية الودودة اللي بتساعد أفراد العيلة في الاستفادة من أدوات المنظومة.',
      visualType: 'asset' as const,
      assetSrc: shamousaAvatarImg,
      assetAlt: 'شموسة الشمساوية',
      actionLabel: 'تعرّف على شموسة',
      onClick: () => onOpenFunnelPath('/go/shamousa'),
    },
    {
      id: 'tools',
      title: 'أدوات الإدارة والتطوير',
      desc: 'مجموعة من الأدوات المساعدة لتنظيم الأعمال والتكاليف والمخزون والإنتاج وفقاً للوحدات المتاحة لكل عضو.',
      visualType: 'icon' as const,
      icon: Sliders,
      actionLabel: 'جرّب حاسبة التسعير',
      onClick: onOpenFreeCalculator,
    },
  ];

  // Super Admin typography & colors
  const activeHeadingFont = aboutCfg.typography?.headingFont
    ? `'${aboutCfg.typography.headingFont}', Cairo, sans-serif`
    : globalHeadingFont;
  const activeBodyFont = aboutCfg.typography?.bodyFont
    ? `'${aboutCfg.typography.bodyFont}', Cairo, sans-serif`
    : globalBodyFont;

  const navyColor = isDarkMode ? '#FAF6EE' : aboutCfg.colors.navyHeadline || '#0B152B';
  const bodyColor = isDarkMode ? '#F1F5F9' : aboutCfg.colors.bodyInk || '#111827';
  const accentColor = aboutCfg.colors.accentOrange || '#EA580C';
  const pageBgHex = isDarkMode ? '#081020' : aboutCfg.colors.beigeBg || '#FAF6EE';
  const bgImgOpacity = Math.max(0, Math.min(65, aboutCfg.colors.bgImageOpacity ?? 24)) / 100;

  const surfaceCardClass = isDarkMode
    ? 'bg-[#0F1B33]/88 backdrop-blur-[2px] border-[#243963] text-[#FAF6EE]'
    : 'bg-white/88 backdrop-blur-[2px] border-[#DFD2BA] text-[#0B152B] shadow-xs';
  const warmBandClass = isDarkMode
    ? 'bg-[#0C172D] border-[#1D2F52]'
    : 'bg-[#F3EBD9]/75 border-[#E2D4BA]';

  /** Genuinely VISIBLE translucent photography behind text — NO heavy opaque blanket drowning the photo! */
  const renderTranslucentBg = (imgUrl?: string, darkOverlay = false) => {
    if (!imgUrl || bgImgOpacity <= 0) return null;
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
        <img
          src={imgUrl}
          alt=""
          className="w-full h-full object-cover scale-105"
          style={{ opacity: bgImgOpacity }}
          loading="lazy"
        />
        <div
          className="absolute inset-0"
          style={{
            background: darkOverlay
              ? 'linear-gradient(180deg, rgba(11,21,43,0.48) 0%, rgba(11,21,43,0.30) 50%, rgba(11,21,43,0.54) 100%)'
              : isDarkMode
              ? 'linear-gradient(180deg, rgba(8,16,32,0.52) 0%, rgba(8,16,32,0.34) 50%, rgba(8,16,32,0.56) 100%)'
              : 'linear-gradient(180deg, rgba(250,246,238,0.44) 0%, rgba(250,246,238,0.22) 50%, rgba(250,246,238,0.48) 100%)',
          }}
        />
      </div>
    );
  };

  const handleCustomCtaClick = (sec: AboutCustomSection) => {
    switch (sec.ctaAction) {
      case 'join_supplier':
        onJoinSupplier();
        return;
      case 'open_market':
        onOpenMarket();
        return;
      case 'open_suppliers_market':
        onOpenSuppliersMarket();
        return;
      case 'open_calculator':
        onOpenFreeCalculator();
        return;
      case 'custom_url':
        if (sec.ctaUrl && sec.ctaUrl.trim()) {
          window.location.href = sec.ctaUrl.trim();
        }
        return;
      case 'join_family':
      default:
        handleJoinFamilyTracked();
    }
  };

  const renderCustomSection = (sec: AboutCustomSection): React.ReactNode => {
    const darkSec = sec.themeStyle === 'dark';
    const warmSec = sec.themeStyle === 'warm';
    const sectionBgClass = darkSec
      ? 'bg-[#0B152B] text-[#FAF6EE] border-b border-[#1B2C4D]'
      : warmSec
      ? `border-b ${warmBandClass}`
      : 'border-b border-[#E2D4BA] dark:border-[#1B2C4D]';
    const open = isChapterOpen(sec.id, sec.defaultOpen);
    const hasMainImg = Boolean(sec.imageUrl && sec.imageUrl.trim());
    const layout = sec.layoutStyle || 'split_right';
    const textColClass = hasMainImg && layout !== 'centered' ? 'lg:col-span-7' : 'lg:col-span-12';
    const imgColClass = 'lg:col-span-5';

    return (
      <section className={`relative overflow-hidden py-10 sm:py-14 ${sectionBgClass}`}>
        {renderTranslucentBg(sec.bgImageUrl, darkSec)}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <CollapsibleChapterHeader
            eyebrow={sec.eyebrow}
            title={sec.headline}
            titleHighlight={sec.headlineHighlight}
            isOpen={open}
            onToggle={() => toggleChapter(sec.id, sec.defaultOpen)}
            darkSection={darkSec}
            isDarkMode={isDarkMode}
            headingFont={activeHeadingFont}
            headingWeight={headingWeight}
            headlineColor={navyColor}
            accentColor={darkSec ? '#F97316' : accentColor}
          />

          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="space-y-6 pt-1">
                  <SectionVideosSlot videos={sec.videos} position="above" />

                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center ${
                      layout === 'centered' ? 'max-w-4xl mx-auto' : ''
                    }`}
                  >
                    {hasMainImg && (
                      <div
                        className={`${
                          layout === 'centered'
                            ? 'lg:col-span-12'
                            : layout === 'split_left'
                            ? `${imgColClass} order-1`
                            : `${imgColClass} order-2`
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(sec.imageUrl!)}
                          className="w-full rounded-2xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-[#0B152B] block cursor-zoom-in"
                        >
                          <img
                            src={sec.imageUrl}
                            alt={sec.headline}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full aspect-[16/10] object-cover"
                          />
                        </button>
                      </div>
                    )}

                    <div
                      className={`${
                        layout === 'centered'
                          ? 'lg:col-span-12 space-y-4'
                          : layout === 'split_left'
                          ? `${textColClass} order-2 space-y-4`
                          : `${textColClass} order-1 space-y-4`
                      }`}
                    >
                      {sec.subheadline && (
                        <p
                          className="text-sm sm:text-base font-extrabold leading-relaxed"
                          style={{ color: darkSec ? '#FAF6EE' : navyColor }}
                        >
                          {sec.subheadline}
                        </p>
                      )}

                      {(sec.bodyParagraphs || []).length > 0 && (
                        <div
                          className="space-y-3 text-sm sm:text-[15px] font-semibold leading-7"
                          style={{ color: darkSec ? '#F1F5F9' : bodyColor }}
                        >
                          {sec.bodyParagraphs.map((para, idx) => (
                            <p key={idx}>{para}</p>
                          ))}
                        </div>
                      )}

                      {(sec.bulletPoints || []).length > 0 && (
                        <ul className="space-y-2">
                          {(sec.bulletPoints || []).map((pt, idx) => (
                            <li
                              key={idx}
                              className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-start gap-2.5 ${
                                darkSec
                                  ? 'bg-[#101E3A]/92 border-[#F3EBD9]/20 text-[#F1F5F9]'
                                  : surfaceCardClass
                              }`}
                            >
                              <span
                                className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: darkSec ? '#F97316' : accentColor }}
                              />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {sec.ctaLabel && sec.ctaLabel.trim().length > 0 && (
                        <div className="pt-1">
                          <InlineStoryCta
                            label={sec.ctaLabel}
                            onClick={() => handleCustomCtaClick(sec)}
                            accentColor={accentColor}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <SectionPhotoGallery
                    urls={sec.galleryUrls}
                    onZoom={setLightboxUrl}
                    darkSection={darkSec}
                  />

                  <SectionVideosSlot videos={sec.videos} position="below" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    );
  };

  const renderSectionById = (sectionId: string): React.ReactNode => {
    switch (sectionId) {
      case 'hero':
        return (
        <section className="relative overflow-hidden border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          {renderTranslucentBg(aboutCfg.hero.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12 sm:pt-10 sm:pb-14">
            <SectionVideosSlot videos={aboutCfg.hero.videos} position="above" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="lg:col-span-6 space-y-4"
              >
                {/* هيدلاين متزن ومريح للعين — مش واخد نص الشاشة */}
                <h1
                  style={{
                    fontFamily: activeHeadingFont,
                    fontWeight: headingWeight,
                    color: navyColor,
                  }}
                  className="text-xl sm:text-2xl lg:text-[1.95rem] leading-[1.35] tracking-tight"
                >
                  {aboutCfg.hero.headline}{' '}
                  <span style={{ color: accentColor }}>{aboutCfg.hero.headlineHighlight}</span>
                </h1>

                <p
                  className="text-sm sm:text-base font-extrabold leading-relaxed"
                  style={{ color: navyColor }}
                >
                  {aboutCfg.hero.subheadline}
                </p>

                <div
                  className="space-y-2.5 text-sm sm:text-[15px] font-semibold leading-7"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.hero.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                {/* زرار واحد لطيف وخفيف في نهاية الفقرة */}
                <div className="pt-1 flex items-center justify-end sm:justify-start">
                  <InlineStoryCta
                    label={aboutCfg.hero.ctaLabel || 'خليك جزء من الحكاية'}
                    onClick={handleJoinFamilyTracked}
                    accentColor={accentColor}
                  />
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.08 }}
                className="lg:col-span-6"
              >
                <div className="relative rounded-2xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-[#0B152B]">
                  <img
                    src={aboutCfg.hero.imageUrl || '/assets/about/hero-family.jpg'}
                    alt="فنانين وحرفيين مصريين يتعاونون معاً داخل ورشة إبداعية — عيلة الشمساوية"
                    className="w-full aspect-[16/10] object-cover"
                    loading="eager"
                  />
                  <div className="bg-[#0B152B] px-4 py-3 border-t-2 border-[#EA580C] flex items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm font-black text-[#FAF6EE]">
                      {aboutCfg.hero.captionQuote}
                    </p>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />
                  </div>
                </div>
              </motion.div>
            </div>

            <SectionPhotoGallery urls={aboutCfg.hero.galleryUrls} onZoom={setLightboxUrl} />
            <SectionVideosSlot videos={aboutCfg.hero.videos} position="below" />
          </div>
        </section>
        );

      case 'origin':
        return (
        <section
          id="shams-craft-origin"
          className={`relative overflow-hidden py-10 sm:py-14 border-b ${warmBandClass}`}
        >
          {renderTranslucentBg(aboutCfg.origin.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.origin.eyebrow}
              title={aboutCfg.origin.headline}
              isOpen={Boolean(openChapters.origin)}
              onToggle={() => toggleChapter('origin')}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor={accentColor}
            />

            <AnimatePresence initial={false}>
              {openChapters.origin && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-6 pt-1">
                    <SectionVideosSlot videos={aboutCfg.origin.videos} position="above" />

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                      <div className="lg:col-span-5 order-2 lg:order-1">
                        <div className="rounded-2xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-lg bg-white dark:bg-[#0F1B33]">
                          <img
                            src={aboutCfg.origin.imageUrl || '/assets/about/shams-craft-origin.jpg'}
                            alt="ورشة مصرية حقيقية للحرف اليدوية — الشمس كرافت"
                            className="w-full aspect-[4/3] object-cover"
                            loading="lazy"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-7 order-1 lg:order-2 space-y-4">
                        <p
                          className="text-sm sm:text-base font-extrabold leading-relaxed"
                          style={{ color: navyColor }}
                        >
                          {aboutCfg.origin.subheadline}
                        </p>

                        <div
                          className="space-y-3 text-sm sm:text-[15px] font-semibold leading-7"
                          style={{ color: bodyColor }}
                        >
                          {aboutCfg.origin.bodyParagraphs.map((para, idx) => (
                            <p key={idx}>{para}</p>
                          ))}
                        </div>

                        <div className="space-y-2">
                          {aboutCfg.origin.observations.map((obs) => (
                            <div
                              key={obs}
                              className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-start gap-2.5 ${surfaceCardClass}`}
                            >
                              <span
                                className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: accentColor }}
                              />
                              <span style={{ color: bodyColor }}>{obs}</span>
                            </div>
                          ))}
                        </div>

                        <div
                          className="rounded-2xl bg-[#0B152B] text-[#FAF6EE] p-4 sm:p-5 border-r-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
                          style={{ borderRightColor: accentColor }}
                        >
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-[#F3EBD9]">ومن هنا بدأ السؤال:</p>
                            <p className="text-sm sm:text-base font-black leading-relaxed">
                              {aboutCfg.origin.turningQuestion}
                            </p>
                            <p className="text-xs sm:text-sm font-black text-[#F97316]">
                              {aboutCfg.origin.turningAnswer}
                            </p>
                          </div>
                          <div className="shrink-0">
                            <InlineStoryCta
                              label={aboutCfg.origin.ctaLabel || 'ابدأ معانا الحكاية'}
                              onClick={handleJoinFamilyTracked}
                              accentColor={accentColor}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <SectionPhotoGallery urls={aboutCfg.origin.galleryUrls} onZoom={setLightboxUrl} />
                    <SectionVideosSlot videos={aboutCfg.origin.videos} position="below" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
        );

      case 'founder':
        return (
        <section className="relative overflow-hidden py-10 sm:py-14 border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          {renderTranslucentBg(aboutCfg.founder.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.founder.eyebrow}
              title={aboutCfg.founder.headline}
              isOpen={Boolean(openChapters.founder)}
              onToggle={() => toggleChapter('founder')}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor={accentColor}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
              {/* صورة المهندس حسام الفردية — تظل ظاهرة دائماً تحت العنوان حتى عند طي الكلام */}
              <motion.div
                {...SLIDE_IN}
                className={`${openChapters.founder ? 'lg:col-span-5' : 'lg:col-span-5 max-w-md'} space-y-3`}
              >
                <div className="rounded-2xl overflow-hidden border-2 border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-[#0B152B]">
                  <img
                    src={aboutCfg.founder.imageUrl || '/assets/about/founder-hossam-portrait.jpg'}
                    alt="المهندس حسام بسيوني — مؤسس الشمس كرافت وتايجوس وصاحب رؤية منظومة الشمساوية"
                    className="w-full h-auto object-cover"
                    loading="lazy"
                  />
                </div>
                <div className={`rounded-xl border px-4 py-3 space-y-0.5 ${surfaceCardClass}`}>
                  <h3
                    style={{
                      fontFamily: activeHeadingFont,
                      fontWeight: headingWeight,
                      color: navyColor,
                    }}
                    className="text-lg sm:text-xl"
                  >
                    {aboutCfg.founder.founderName}
                  </h3>
                  <p className="text-xs sm:text-sm font-extrabold" style={{ color: accentColor }}>
                    {aboutCfg.founder.founderTitle}
                  </p>
                </div>
              </motion.div>

              {/* تفاصيل قصة المهندس حسام — تفتح وتقفل بنعومة مع السهم */}
              <AnimatePresence initial={false}>
                {openChapters.founder && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="lg:col-span-7 overflow-hidden space-y-5"
                  >
                    <SectionVideosSlot videos={aboutCfg.founder.videos} position="above" />

                    <p
                      className="text-sm sm:text-base font-extrabold leading-relaxed"
                      style={{ color: navyColor }}
                    >
                      {aboutCfg.founder.subheadline}
                    </p>

                    <div
                      className="space-y-3 text-sm sm:text-[15px] font-semibold leading-7"
                      style={{ color: bodyColor }}
                    >
                      {aboutCfg.founder.bodyParagraphs.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {aboutCfg.founder.lenses.map((item) => (
                        <div
                          key={item.lens}
                          className={`rounded-xl border p-3.5 space-y-1 ${surfaceCardClass}`}
                        >
                          <h4 className="text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                            {item.lens}
                          </h4>
                          <p
                            className="text-xs sm:text-sm font-semibold leading-6"
                            style={{ color: bodyColor }}
                          >
                            {item.text}
                          </p>
                        </div>
                      ))}
                    </div>

                    <blockquote
                      className="rounded-2xl bg-[#F3EBD9]/95 dark:bg-[#101E3A]/95 border border-[#DFD2BA] dark:border-[#253B63] border-r-4 p-4 sm:p-5 space-y-2.5"
                      style={{ borderRightColor: accentColor }}
                    >
                      <p
                        className="text-sm font-bold leading-7"
                        style={{ color: navyColor }}
                      >
                        {aboutCfg.founder.quote}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <footer className="text-xs font-black" style={{ color: accentColor }}>
                          — {aboutCfg.founder.founderName}
                        </footer>
                        <InlineStoryCta
                          label={aboutCfg.founder.ctaLabel || 'إيدك في إيدينا'}
                          onClick={handleJoinFamilyTracked}
                          accentColor={accentColor}
                        />
                      </div>
                    </blockquote>

                    <SectionPhotoGallery urls={aboutCfg.founder.galleryUrls} onZoom={setLightboxUrl} />
                    <SectionVideosSlot videos={aboutCfg.founder.videos} position="below" />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>
        );

      case 'tygos':
        return (
        <section className={`relative overflow-hidden py-10 sm:py-14 border-b ${warmBandClass}`}>
          {renderTranslucentBg(aboutCfg.tygos.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.tygos.eyebrow}
              title={aboutCfg.tygos.headline}
              isOpen={Boolean(openChapters.tygos)}
              onToggle={() => toggleChapter('tygos')}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor={accentColor}
            />

            <AnimatePresence initial={false}>
              {openChapters.tygos && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-6 pt-1">
                    <SectionVideosSlot videos={aboutCfg.tygos.videos} position="above" />

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                      <div className="lg:col-span-6 space-y-4">
                        <p
                          className="text-sm sm:text-base font-extrabold leading-relaxed"
                          style={{ color: navyColor }}
                        >
                          {aboutCfg.tygos.subheadline}
                        </p>

                        <div
                          className="space-y-3 text-sm sm:text-[15px] font-semibold leading-7"
                          style={{ color: bodyColor }}
                        >
                          {aboutCfg.tygos.bodyParagraphs.map((para, idx) => (
                            <p key={idx}>{para}</p>
                          ))}
                        </div>

                        <div className={`rounded-xl border p-4 space-y-2 ${surfaceCardClass}`}>
                          <p className="text-xs font-black" style={{ color: accentColor }}>
                            من أهم المجالات اللي بنركز عليها:
                          </p>
                          <ul className="space-y-1.5 text-xs sm:text-sm font-bold" style={{ color: bodyColor }}>
                            {aboutCfg.tygos.sectors.map((sec, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span
                                  className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: idx === 0 ? accentColor : navyColor }}
                                />
                                <span>{sec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2">
                          {aboutCfg.tygos.perspectives.map((p) => (
                            <div key={p.title} className={`rounded-xl border p-3 ${surfaceCardClass}`}>
                              <span className="block text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                                {p.title}
                              </span>
                              <span
                                className="block text-xs sm:text-sm font-semibold mt-0.5 leading-6"
                                style={{ color: bodyColor }}
                              >
                                {p.desc}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <p className="text-xs sm:text-sm font-extrabold leading-7 flex-1" style={{ color: navyColor }}>
                            {aboutCfg.tygos.closingLine}
                          </p>
                          <InlineStoryCta
                            label={aboutCfg.tygos.ctaLabel || 'جرّب أدواتنا مجاناً'}
                            onClick={handleJoinFamilyTracked}
                            accentColor={accentColor}
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-6">
                        <div className="rounded-2xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-[#0B152B]">
                          <img
                            src={aboutCfg.tygos.imageUrl || '/assets/about/tygos-craft-tech.jpg'}
                            alt="التكنولوجيا في خدمة الحرف اليدوية — تايجوس"
                            className="w-full aspect-[4/3] object-cover"
                            loading="lazy"
                          />
                        </div>
                      </div>
                    </div>

                    <SectionPhotoGallery urls={aboutCfg.tygos.galleryUrls} onZoom={setLightboxUrl} />
                    <SectionVideosSlot videos={aboutCfg.tygos.videos} position="below" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
        );

      case 'familyHeart':
        return (
        <section className="relative py-12 sm:py-16 bg-[#0B152B] text-[#FAF6EE] overflow-hidden">
          {renderTranslucentBg(aboutCfg.familyHeart.bgImageUrl, true)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.familyHeart.eyebrow}
              title={aboutCfg.familyHeart.headline}
              titleHighlight={aboutCfg.familyHeart.headlineHighlight}
              isOpen={Boolean(openChapters.familyHeart)}
              onToggle={() => toggleChapter('familyHeart')}
              darkSection={true}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor="#F97316"
            />

            <AnimatePresence initial={false}>
              {openChapters.familyHeart && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-8 pt-1">
                    <SectionVideosSlot videos={aboutCfg.familyHeart.videos} position="above" />

                    {/* الصورة الجماعية الأصلية باللافتة */}
                    <div className="rounded-2xl overflow-hidden border-2 border-[#EA580C]/50 shadow-2xl bg-[#101E3A]">
                      <img
                        src={aboutCfg.familyHeart.imageUrl || '/assets/about/family-group-og.jpg'}
                        alt="أفراد عيلة الشمساوية مع المهندس حسام بسيوني — إحنا مش بنبني منصة إحنا بنبني عيلة كلنا في ضهر بعض"
                        className="w-full h-auto object-cover"
                        loading="lazy"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                      {aboutCfg.familyHeart.roles.map((item) => (
                        <div
                          key={item.role}
                          className="rounded-xl bg-[#101E3A]/92 border border-[#F3EBD9]/20 p-4 space-y-1.5"
                        >
                          <span className="inline-block text-sm font-black text-[#F97316]">
                            {item.role}
                          </span>
                          <p className="text-xs sm:text-sm font-semibold leading-6 text-[#F1F5F9]">
                            {item.line}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 text-sm sm:text-[15px] font-semibold leading-7 text-[#F1F5F9]">
                      {aboutCfg.familyHeart.bodyParagraphs.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>

                    <div className="max-w-4xl mx-auto rounded-2xl bg-[#101E3A]/95 border border-[#EA580C]/55 px-5 py-6 sm:px-8 text-center space-y-4">
                      <p
                        style={{ fontFamily: activeHeadingFont, fontWeight: headingWeight }}
                        className="text-lg sm:text-2xl leading-snug text-[#FAF6EE]"
                      >
                        {aboutCfg.familyHeart.monumentStatement}{' '}
                        <span className="text-[#F97316]">
                          {aboutCfg.familyHeart.monumentHighlight}
                        </span>
                      </p>
                      <InlineStoryCta
                        label={aboutCfg.familyHeart.ctaLabel || 'مكانك وسطنا محفوظ'}
                        onClick={handleJoinFamilyTracked}
                        accentColor={accentColor}
                      />
                    </div>

                    <SectionPhotoGallery
                      urls={aboutCfg.familyHeart.galleryUrls}
                      onZoom={setLightboxUrl}
                      darkSection={true}
                    />
                    <SectionVideosSlot videos={aboutCfg.familyHeart.videos} position="below" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
        );

      case 'ecosystem':
        return (
        <section className="relative overflow-hidden py-10 sm:py-14 border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          {renderTranslucentBg(aboutCfg.ecosystem.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.ecosystem.eyebrow}
              title={aboutCfg.ecosystem.headline}
              isOpen={Boolean(openChapters.ecosystem)}
              onToggle={() => toggleChapter('ecosystem')}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor={accentColor}
            />

            <AnimatePresence initial={false}>
              {openChapters.ecosystem && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-6 pt-1">
                    <SectionVideosSlot videos={aboutCfg.ecosystem.videos} position="above" />

                    <p
                      className="text-sm sm:text-base font-semibold leading-7 max-w-3xl"
                      style={{ color: bodyColor }}
                    >
                      {aboutCfg.ecosystem.subheadline}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {ecosystemUnits.map((unit) => {
                        const IconComponent = unit.visualType === 'icon' ? unit.icon : null;
                        return (
                          <article
                            key={unit.id}
                            className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition hover:border-[#EA580C] ${surfaceCardClass}`}
                          >
                            <div className="space-y-3">
                              {unit.visualType === 'asset' ? (
                                <div className="w-14 h-14 rounded-xl bg-[#0B152B] border border-[#EA580C]/40 p-1.5 flex items-center justify-center">
                                  <img
                                    src={unit.assetSrc}
                                    alt={unit.assetAlt}
                                    className="w-full h-full object-contain"
                                    loading="lazy"
                                  />
                                </div>
                              ) : (
                                <div
                                  className="w-11 h-11 rounded-xl bg-[#F3EBD9] dark:bg-[#162647] border border-[#DFD2BA] dark:border-[#243963] flex items-center justify-center"
                                  style={{ color: accentColor }}
                                >
                                  {IconComponent && <IconComponent className="w-5 h-5" />}
                                </div>
                              )}

                              <div className="space-y-1.5">
                                <h3 className="text-base font-black" style={{ color: navyColor }}>
                                  {unit.title}
                                </h3>
                                <p
                                  className="text-xs sm:text-sm font-semibold leading-6"
                                  style={{ color: bodyColor }}
                                >
                                  {unit.desc}
                                </p>
                              </div>
                            </div>

                            <div>
                              <button
                                type="button"
                                onClick={unit.onClick}
                                style={{ color: accentColor }}
                                className="inline-flex items-center gap-1.5 text-xs font-black hover:underline cursor-pointer"
                              >
                                <span>{unit.actionLabel}</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    <div className="flex justify-end">
                      <InlineStoryCta
                        label={aboutCfg.ecosystem.ctaLabel || 'يشرفنا تكون جزء من المنظومة'}
                        onClick={handleJoinFamilyTracked}
                        accentColor={accentColor}
                      />
                    </div>

                    <SectionPhotoGallery urls={aboutCfg.ecosystem.galleryUrls} onZoom={setLightboxUrl} />
                    <SectionVideosSlot videos={aboutCfg.ecosystem.videos} position="below" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
        );

      case 'vision':
        return (
        <section className={`relative overflow-hidden py-10 sm:py-14 border-b ${warmBandClass}`}>
          {renderTranslucentBg(aboutCfg.vision.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <CollapsibleChapterHeader
              eyebrow={aboutCfg.vision.eyebrow}
              title={aboutCfg.vision.headline}
              isOpen={Boolean(openChapters.vision)}
              onToggle={() => toggleChapter('vision')}
              isDarkMode={isDarkMode}
              headingFont={activeHeadingFont}
              headingWeight={headingWeight}
              headlineColor={navyColor}
              accentColor={accentColor}
            />

            <AnimatePresence initial={false}>
              {openChapters.vision && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-6 pt-1">
                    <SectionVideosSlot videos={aboutCfg.vision.videos} position="above" />

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                      <div className="lg:col-span-5 space-y-4">
                        <div
                          className="space-y-3 text-sm sm:text-[15px] font-semibold leading-7"
                          style={{ color: bodyColor }}
                        >
                          {aboutCfg.vision.bodyParagraphs.map((para, idx) => (
                            <p key={idx}>{para}</p>
                          ))}
                        </div>

                        <ul className="space-y-2 text-xs sm:text-sm font-bold" style={{ color: navyColor }}>
                          {aboutCfg.vision.dreams.map((dream) => (
                            <li key={dream} className="flex items-start gap-2">
                              <Sparkles
                                className="w-4 h-4 shrink-0 mt-0.5"
                                style={{ color: accentColor }}
                              />
                              <span>{dream}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="pt-1">
                          <InlineStoryCta
                            label={aboutCfg.vision.ctaLabel || 'نكبر سوا خطوة بخطوة'}
                            onClick={handleJoinFamilyTracked}
                            accentColor={accentColor}
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-7">
                        <div className="rounded-2xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-[#0B152B]">
                          <img
                            src={aboutCfg.vision.imageUrl || '/assets/about/future-vision.jpg'}
                            alt="فنانين ومبدعين مصريين يتطلعون لمستقبل أكبر من الحدود — عيلة الشمساوية"
                            className="w-full aspect-[16/10] object-cover"
                            loading="lazy"
                          />
                        </div>
                      </div>
                    </div>

                    <SectionPhotoGallery urls={aboutCfg.vision.galleryUrls} onZoom={setLightboxUrl} />
                    <SectionVideosSlot videos={aboutCfg.vision.videos} position="below" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
        );

      case 'finalInvitation':
        return (
        <section className="py-12 sm:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#0B152B] text-[#FAF6EE] border border-[#EA580C]/45 px-6 py-9 sm:px-10 sm:py-12 text-center space-y-5 shadow-xl">
              <div className="flex justify-center">
                <AlShamsBrandLogo size="md" isDark={true} />
              </div>

              <SectionVideosSlot videos={aboutCfg.finalInvitation.videos} position="above" />

              <div className="space-y-2.5 max-w-2xl mx-auto">
                <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#F97316]">
                  <Users className="w-4 h-4" />
                  <span>{aboutCfg.finalInvitation.eyebrow}</span>
                </div>
                <h2
                  style={{ fontFamily: activeHeadingFont, fontWeight: headingWeight }}
                  className="text-2xl sm:text-3xl leading-snug text-[#FAF6EE]"
                >
                  {aboutCfg.finalInvitation.headline}{' '}
                  <span className="text-[#F97316]">
                    {aboutCfg.finalInvitation.headlineHighlight}
                  </span>
                </h2>
                <div className="space-y-2 text-xs sm:text-sm font-semibold leading-7 text-[#F1F5F9]">
                  {aboutCfg.finalInvitation.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleJoinFamilyTracked}
                  style={{ backgroundColor: accentColor }}
                  className="px-5 py-3 rounded-xl hover:brightness-110 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <HandHeart className="w-4 h-4" />
                  <span>{aboutCfg.finalInvitation.primaryCtaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onJoinSupplier}
                  className="px-5 py-3 rounded-xl bg-[#FAF6EE] hover:bg-[#F3EBD9] text-[#0B152B] text-xs sm:text-sm font-black inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Truck className="w-4 h-4 text-[#EA580C]" />
                  <span>{aboutCfg.finalInvitation.supplierCtaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenMarket}
                  className="px-4 py-3 rounded-xl border border-[#F3EBD9]/35 hover:border-[#F97316] text-[#FAF6EE] text-xs sm:text-sm font-black inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Store className="w-4 h-4 text-[#F97316]" />
                  <span>{aboutCfg.finalInvitation.marketCtaLabel}</span>
                </button>
              </div>

              <SectionPhotoGallery
                urls={aboutCfg.finalInvitation.galleryUrls}
                onZoom={setLightboxUrl}
                darkSection={true}
              />
              <SectionVideosSlot videos={aboutCfg.finalInvitation.videos} position="below" />
            </div>
          </div>
        </section>
        );

      default: {
        const customSec = customSectionsMap.get(sectionId);
        return customSec ? renderCustomSection(customSec) : null;
      }
    }
  };

  return (
    <div
      dir="rtl"
      style={{ fontFamily: activeBodyFont, backgroundColor: pageBgHex, color: bodyColor }}
      className="min-h-screen w-full max-w-full overflow-x-clip transition-colors duration-300"
    >
      {/* Unified Top Navigation Bar */}
      <SharedLandingTopBar
        theme={theme}
        isEn={false}
        mode="funnel"
        activeNavKey="about"
        onGoHome={onGoHome}
        onOpenAbout={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenLogin={onOpenLogin}
        onOpenRegister={handleJoinFamilyTracked}
        onOpenRegisterSupplier={onJoinSupplier}
        onOpenMarketplace={onOpenMarket}
        onOpenSuppliersMarket={onOpenSuppliersMarket}
        onOpenFreeCalculator={onOpenFreeCalculator}
        onToggleTheme={onToggleTheme}
      />

      {/* Only show a quiet 1-line invite strip if an actual member referral (?ref= / ?by=) brought the visitor */}
      {hasRealMemberReferral && (
        <div className="bg-[#0B152B] text-[#FAF6EE] border-b border-[#EA580C]/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-center gap-2 text-center">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
            <p className="text-xs sm:text-sm font-black">{inviteBanner.headlineText}</p>
          </div>
        </div>
      )}

      <main className="w-full">
        {/* السطر الأول الثابت دائماً مهما تغيّر ترتيب المجموعات: حكاية الشمساوية + نسخ ومشاركة */}
        <div className="border-b border-[#0B152B]/12 dark:border-[#F3EBD9]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlShamsBrandIcon size="xs" isDark={isDarkMode} />
              <span
                style={{ fontFamily: activeHeadingFont, color: navyColor }}
                className="text-base sm:text-xl font-black tracking-tight truncate"
              >
                {aboutCfg.pageHeaderTitle || 'حكاية الشمساوية'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyAboutLink}
                title={copiedUrl ? 'تم النسخ' : 'نسخ الرابط'}
                aria-label="نسخ الرابط"
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                  copiedUrl
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white/90 dark:bg-[#101E3A] border-[#D8CBB3] dark:border-[#243963] text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C]'
                }`}
              >
                {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleShareAboutLink}
                title="مشاركة الحكاية"
                aria-label="مشاركة الحكاية"
                className="w-9 h-9 rounded-xl border bg-white/90 dark:bg-[#101E3A] border-[#D8CBB3] dark:border-[#243963] text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C] flex items-center justify-center transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {visibleSectionIds.map((sectionId) => (
          <React.Fragment key={sectionId}>{renderSectionById(sectionId)}</React.Fragment>
        ))}
      </main>

      {/* Photo Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="إغلاق الصورة"
            className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="معاينة الصورة"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}

      {/* Context-aware Floating Shamousa Widget */}
      <ShamousaLandingWidget
        activeFilter={null}
        onApplyFilter={() => {}}
        onNavigateAction={(action) => {
          if (action === 'register_supplier') {
            onJoinSupplier();
          } else if (action === 'open_marketplace') {
            onOpenMarket();
          } else if (action === 'open_suppliers_market') {
            onOpenSuppliersMarket();
          } else if (action === 'open_login') {
            onOpenLogin();
          } else {
            handleJoinFamilyTracked();
          }
        }}
        funnelContext={aboutShamousaContext}
        onNavigateFunnelPath={onOpenFunnelPath}
        onStartCurrentFunnelSignup={handleJoinFamilyTracked}
      />
    </div>
  );
};
