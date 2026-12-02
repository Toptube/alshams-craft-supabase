import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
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
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AlShamsBrandIcon,
  AlShamsBrandLogo,
  falconAvatarImg,
  shamousaAvatarImg,
} from '../brand/BrandAssets';
import { SharedLandingTopBar, useSharedLandingTheme } from './SharedLandingTopBar';
import { ShamousaFunnelContext, ShamousaLandingWidget } from './ShamousaLandingWidget';
import { trackAnalyticsEvent } from '../../services/analyticsTrackingService';
import {
  AboutPageCmsConfig,
  DEFAULT_ABOUT_PAGE_CMS,
  getStoredLandingCmsConfig,
} from '../../types/landingCms';
import { syncPlatformSettingsFromCloud } from '../../services/marketplaceCartService';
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

const KINETIC_SLIDE_UP = {
  initial: { opacity: 0, y: 26 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.12 },
  transition: { duration: 0.58, ease: [0.22, 1, 0.36, 1] as const },
};

const KINETIC_SCALE_IN = {
  initial: { opacity: 0, scale: 0.96, y: 18 },
  whileInView: { opacity: 1, scale: 1, y: 0 },
  viewport: { once: true, amount: 0.14 },
  transition: { duration: 0.62, ease: [0.22, 1, 0.36, 1] as const },
};

/** Subtle contemporary Egyptian geometric divider line */
const EgyptianHairlineDivider: React.FC<{ dark?: boolean; accentHex?: string }> = ({
  dark = false,
  accentHex = '#EA580C',
}) => (
  <div className="flex items-center justify-center gap-3 py-1 select-none" aria-hidden="true">
    <span
      className={`h-px flex-1 max-w-[120px] ${
        dark ? 'bg-[#F3EBD9]/25' : 'bg-[#0B152B]/20 dark:bg-[#F3EBD9]/20'
      }`}
    />
    <span className="w-2 h-2 rotate-45" style={{ backgroundColor: accentHex }} />
    <span
      className={`w-1.5 h-1.5 rotate-45 ${
        dark ? 'bg-[#F3EBD9]/70' : 'bg-[#0B152B]/70 dark:bg-[#F3EBD9]/70'
      }`}
    />
    <span className="w-2 h-2 rotate-45" style={{ backgroundColor: accentHex }} />
    <span
      className={`h-px flex-1 max-w-[120px] ${
        dark ? 'bg-[#F3EBD9]/25' : 'bg-[#0B152B]/20 dark:bg-[#F3EBD9]/20'
      }`}
    />
  </div>
);

/** Collapsible section drawer + contextual signup CTA placed under every story chapter */
const SectionInteractiveFooter: React.FC<{
  sectionId: string;
  isOpen: boolean;
  onToggle: () => void;
  moreTitle: string;
  moreDetails: string[];
  ctaLabel: string;
  onCtaClick: () => void;
  onLoginClick: () => void;
  darkSection?: boolean;
  isDarkMode?: boolean;
  accentColor: string;
  headlineColor: string;
  bodyColor: string;
}> = ({
  isOpen,
  onToggle,
  moreTitle,
  moreDetails,
  ctaLabel,
  onCtaClick,
  onLoginClick,
  darkSection = false,
  isDarkMode = false,
  accentColor,
  headlineColor,
  bodyColor,
}) => {
  const effectiveDark = darkSection || isDarkMode;

  return (
    <div className="mt-8 pt-6 border-t border-dashed border-[#0B152B]/15 dark:border-[#F3EBD9]/20 space-y-4">
      {/* 1. Expand / Collapse Details Button with Rotating Arrow */}
      <div
        className={`rounded-2xl border overflow-hidden transition-colors ${
          effectiveDark
            ? 'bg-[#101E3A]/90 border-[#F3EBD9]/20'
            : 'bg-white/95 border-[#D8CBB3] shadow-xs'
        }`}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-right cursor-pointer transition hover:opacity-90"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ backgroundColor: accentColor }}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <span
              className="text-xs sm:text-sm font-black leading-snug"
              style={{ color: effectiveDark ? '#FAF6EE' : headlineColor }}
            >
              {moreTitle}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-black shrink-0 px-2.5 py-1 rounded-lg ${
              effectiveDark
                ? 'bg-[#F3EBD9]/12 text-[#FBBF24]'
                : 'bg-[#FAF6EE] text-[#0B152B] border border-[#D8CBB3]'
            }`}
          >
            <span>{isOpen ? 'إغلاق التفاصيل' : 'اقرأ التفاصيل'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div
                className={`px-4 sm:px-5 pb-4 pt-2 border-t space-y-2.5 ${
                  effectiveDark ? 'border-[#F3EBD9]/15' : 'border-[#E6DAC4]'
                }`}
              >
                {moreDetails.map((point, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />
                    <p
                      className="text-xs sm:text-sm font-semibold leading-7"
                      style={{ color: effectiveDark ? '#F1F5F9' : bodyColor }}
                    >
                      {point}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 2. Warm Contextual Signup CTA Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onCtaClick}
            style={{ backgroundColor: accentColor }}
            className="px-5 sm:px-6 py-3 rounded-xl text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 hover:brightness-110 transition-all duration-200 active:scale-[0.98] shadow-md cursor-pointer"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{ctaLabel}</span>
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onLoginClick}
            className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-black border transition cursor-pointer ${
              effectiveDark
                ? 'bg-[#081020]/70 border-[#F3EBD9]/30 text-[#FAF6EE] hover:border-[#F97316]'
                : 'bg-white border-[#0B152B]/25 text-[#0B152B] hover:border-[#EA580C]'
            }`}
          >
            لديك حساب؟ سجّل دخولك
          </button>
        </div>

        <span
          className="text-[11px] sm:text-xs font-bold"
          style={{ color: effectiveDark ? '#E2E8F0' : bodyColor }}
        >
          التسجيل مجاني 100% · عيلتك في انتظارك
        </span>
      </div>
    </div>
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
  const { theme, headingFont, bodyFont, headingWeight } = useSharedLandingTheme(isDarkMode);

  const [aboutCfg, setAboutCfg] = useState<AboutPageCmsConfig>(
    () => getStoredLandingCmsConfig().aboutPageConfig || DEFAULT_ABOUT_PAGE_CMS
  );
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});
  const [copiedUrl, setCopiedUrl] = useState(false);

  const refCode = useMemo(() => captureReferralCodeFromCurrentUrl(), []);
  const referrerName = useMemo(() => captureReferrerNameFromCurrentUrl(), []);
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
    document.title = aboutCfg.og.title || DEFAULT_ABOUT_PAGE_CMS.og.title;
    window.scrollTo({ top: 0, behavior: 'auto' });
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: 'standalone:about',
      targetLabel: 'صفحة من نحن — حكاية عيلة الشمساوية',
      eventType: 'funnel_view',
      refCode: refCode || undefined,
    });
  }, [aboutCfg.og.title, refCode]);

  const toggleAccordion = (id: string) => {
    setOpenAccordions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyAboutLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      trackAnalyticsEvent({
        targetType: 'funnel',
        targetKey: 'standalone:about',
        targetLabel: 'صفحة من نحن — حكاية عيلة الشمساوية',
        eventType: 'share_click',
        refCode: refCode || undefined,
      });
      window.setTimeout(() => setCopiedUrl(false), 2400);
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
      targetLabel: 'صفحة من نحن — حكاية عيلة الشمساوية',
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
      targetLabel: 'صفحة من نحن — حكاية عيلة الشمساوية',
      eventType: 'funnel_cta_click',
      refCode: refCode || undefined,
    });
    onJoinFamily();
  };

  const aboutShamousaContext: ShamousaFunnelContext = useMemo(
    () => ({
      key: 'standalone:about',
      titleAr: 'حكاية عيلة الشمساوية — من نحن',
      shortLabelAr: 'عيلة الشمساوية',
      role: 'artisan',
      packageId: 'core_free',
      ctaLabelAr: aboutCfg.hero.ctaLabel || 'يشرفنا تكون عضو في عيلة الشمساوية',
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

  // CMS-driven colors with guaranteed crisp contrast (Deep Royal Navy headlines + Bold Charcoal/Black body text — ZERO pale grey!)
  const navyColor = isDarkMode ? '#FAF6EE' : aboutCfg.colors.navyHeadline || '#0B152B';
  const bodyColor = isDarkMode ? '#F1F5F9' : aboutCfg.colors.bodyInk || '#111827';
  const accentColor = aboutCfg.colors.accentOrange || '#EA580C';
  const pageBgHex = isDarkMode ? '#081020' : aboutCfg.colors.beigeBg || '#FAF6EE';
  const bgImgOpacity = Math.max(0, Math.min(35, aboutCfg.colors.bgImageOpacity ?? 12)) / 100;

  const surfaceCardClass = isDarkMode
    ? 'bg-[#0F1B33]/95 border-[#243963] text-[#FAF6EE]'
    : 'bg-white/95 border-[#DFD2BA] text-[#0B152B] shadow-xs';
  const warmBandClass = isDarkMode
    ? 'bg-[#0C172D] border-[#1D2F52]'
    : 'bg-[#F3EBD9]/75 border-[#E2D4BA]';

  /** Renders subtle low-opacity background photography behind text while maintaining 100% crisp readability */
  const renderTranslucentBg = (imgUrl?: string, darkOverlay = false) => {
    if (!imgUrl || bgImgOpacity <= 0) return null;
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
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
              ? 'linear-gradient(180deg, rgba(11,21,43,0.88) 0%, rgba(11,21,43,0.78) 50%, rgba(11,21,43,0.92) 100%)'
              : isDarkMode
              ? 'linear-gradient(180deg, rgba(8,16,32,0.88) 0%, rgba(8,16,32,0.80) 50%, rgba(8,16,32,0.92) 100%)'
              : 'linear-gradient(180deg, rgba(250,246,238,0.82) 0%, rgba(250,246,238,0.74) 50%, rgba(250,246,238,0.88) 100%)',
          }}
        />
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      style={{ fontFamily: bodyFont, backgroundColor: pageBgHex, color: bodyColor }}
      className="min-h-screen w-full max-w-full overflow-x-clip transition-colors duration-300"
    >
      {/* Unified Top Navigation Bar shared seamlessly with the platform */}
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

      {/* Personalized Referral / Official Family Invitation Ribbon */}
      <div className="bg-[#0B152B] text-[#FAF6EE] border-b border-[#EA580C]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0 animate-pulse"
              style={{ backgroundColor: accentColor }}
            />
            <p className="text-xs sm:text-sm font-black leading-snug">
              {inviteBanner.headlineText}{' '}
              <span className="font-semibold text-[#F3EBD9] hidden sm:inline">
                — {inviteBanner.subText}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyAboutLink}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                copiedUrl
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/12 hover:bg-white/20 text-[#FAF6EE]'
              }`}
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'تم النسخ ✓' : 'نسخ رابط الصفحة'}</span>
            </button>
            <button
              type="button"
              onClick={handleShareAboutLink}
              className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>شارك الحكاية</span>
            </button>
          </div>
        </div>
      </div>

      <main className="w-full">
        {/* ================================================================= */}
        {/* القسم الأول: بداية الحكاية — Hero Section                         */}
        {/* ================================================================= */}
        <section className="relative overflow-hidden border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          {renderTranslucentBg(aboutCfg.hero.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-16 sm:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="lg:col-span-6 space-y-5"
              >
                <div
                  className="flex items-center gap-2.5 text-xs sm:text-sm font-black"
                  style={{ color: accentColor }}
                >
                  <AlShamsBrandIcon size="xs" isDark={isDarkMode} />
                  <span>{aboutCfg.hero.eyebrow}</span>
                </div>

                <h1
                  style={{
                    fontFamily: headingFont,
                    fontWeight: headingWeight,
                    color: navyColor,
                  }}
                  className="text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.24] tracking-tight"
                >
                  {aboutCfg.hero.headline}{' '}
                  <span style={{ color: accentColor }}>{aboutCfg.hero.headlineHighlight}</span>
                </h1>

                <p
                  className="text-base sm:text-lg font-extrabold leading-relaxed"
                  style={{ color: navyColor }}
                >
                  {aboutCfg.hero.subheadline}
                </p>

                <div
                  className="space-y-3 text-sm sm:text-base font-semibold leading-8"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.hero.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleJoinFamilyTracked}
                    style={{ backgroundColor: accentColor }}
                    className="px-7 py-3.5 rounded-xl hover:brightness-110 text-white text-sm sm:text-base font-black inline-flex items-center gap-2.5 transition active:scale-[0.98] shadow-md cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{aboutCfg.hero.ctaLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('shams-craft-origin')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-6 py-3.5 rounded-xl border-2 border-[#0B152B]/25 dark:border-[#F3EBD9]/30 bg-white/95 dark:bg-[#101E3A] text-[#0B152B] dark:text-[#FAF6EE] text-sm font-black hover:border-[#EA580C] transition inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>{aboutCfg.hero.secondaryCtaLabel}</span>
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.1 }}
                className="lg:col-span-6"
              >
                <div className="relative rounded-3xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-2xl bg-[#0B152B] transition-transform duration-500 hover:-translate-y-1">
                  <img
                    src={aboutCfg.hero.imageUrl || '/assets/about/hero-family.jpg'}
                    alt="فنانين وحرفيين مصريين يتعاونون معاً داخل مساحة عمل إبداعية دافئة — عيلة الشمساوية"
                    className="w-full aspect-[16/10] object-cover"
                    loading="eager"
                  />
                  <div className="bg-[#0B152B] px-5 py-3.5 border-t-2 border-[#EA580C] flex items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm font-black text-[#FAF6EE]">
                      {aboutCfg.hero.captionQuote}
                    </p>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />
                  </div>
                </div>
              </motion.div>
            </div>

            <SectionInteractiveFooter
              sectionId="hero"
              isOpen={Boolean(openAccordions.hero)}
              onToggle={() => toggleAccordion('hero')}
              moreTitle={aboutCfg.hero.moreTitle}
              moreDetails={aboutCfg.hero.moreDetails}
              ctaLabel={aboutCfg.hero.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم الثاني: البداية – الشمس كرافت (AlSHams craft)               */}
        {/* ================================================================= */}
        <section
          id="shams-craft-origin"
          className={`relative overflow-hidden py-16 sm:py-24 border-b ${warmBandClass}`}
        >
          {renderTranslucentBg(aboutCfg.origin.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center"
            >
              {/* Authentic Egyptian Craft Workshop Photo */}
              <motion.div {...KINETIC_SCALE_IN} className="lg:col-span-6 order-2 lg:order-1">
                <div className="rounded-3xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-xl bg-white dark:bg-[#0F1B33] transition-transform duration-500 hover:-translate-y-1">
                  <img
                    src={aboutCfg.origin.imageUrl || '/assets/about/shams-craft-origin.jpg'}
                    alt="ورشة مصرية حقيقية للحرف اليدوية — خيوط الجوت والماكرمية والخشب وأدوات العمل اليدوي"
                    className="w-full aspect-[4/3] object-cover"
                    loading="lazy"
                  />
                </div>
              </motion.div>

              {/* Origin Narrative */}
              <div className="lg:col-span-6 order-1 lg:order-2 space-y-6">
                <div className="space-y-2">
                  <p
                    className="text-xs sm:text-sm font-black tracking-wide"
                    style={{ color: accentColor }}
                  >
                    {aboutCfg.origin.eyebrow}
                  </p>
                  <h2
                    style={{
                      fontFamily: headingFont,
                      fontWeight: headingWeight,
                      color: navyColor,
                    }}
                    className="text-2xl sm:text-4xl leading-snug"
                  >
                    {aboutCfg.origin.headline}
                  </h2>
                  <p
                    className="text-sm sm:text-base font-bold leading-relaxed"
                    style={{ color: bodyColor }}
                  >
                    {aboutCfg.origin.subheadline}
                  </p>
                </div>

                <div
                  className="space-y-4 text-sm sm:text-base font-semibold leading-8"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.origin.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                {/* Three Real-World Observations */}
                <div className="space-y-2.5 pt-1">
                  {aboutCfg.origin.observations.map((obs) => (
                    <div
                      key={obs}
                      className={`rounded-xl border px-4 py-3 text-sm font-bold flex items-start gap-3 ${surfaceCardClass}`}
                    >
                      <span
                        className="mt-2 w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: accentColor }}
                      />
                      <span style={{ color: bodyColor }}>{obs}</span>
                    </div>
                  ))}
                </div>

                {/* Turning Point Question */}
                <div
                  className="rounded-2xl bg-[#0B152B] text-[#FAF6EE] p-5 sm:p-6 border-r-4 space-y-2 shadow-lg"
                  style={{ borderRightColor: accentColor }}
                >
                  <p className="text-xs font-bold text-[#F3EBD9]">ومن هنا بدأ السؤال:</p>
                  <p className="text-base sm:text-lg font-black leading-relaxed">
                    {aboutCfg.origin.turningQuestion}
                  </p>
                  <p className="text-sm font-black text-[#F97316] pt-1">
                    {aboutCfg.origin.turningAnswer}
                  </p>
                </div>
              </div>
            </motion.div>

            <SectionInteractiveFooter
              sectionId="origin"
              isOpen={Boolean(openAccordions.origin)}
              onToggle={() => toggleAccordion('origin')}
              moreTitle={aboutCfg.origin.moreTitle}
              moreDetails={aboutCfg.origin.moreDetails}
              ctaLabel={aboutCfg.origin.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم الثالث: صاحب الرؤية – المهندس حسام بسيوني (الصورة الفردية)  */}
        {/* ================================================================= */}
        <section className="relative overflow-hidden py-16 sm:py-24 border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          {renderTranslucentBg(aboutCfg.founder.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <motion.div {...KINETIC_SLIDE_UP} className="max-w-3xl space-y-2.5">
              <p className="text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                {aboutCfg.founder.eyebrow}
              </p>
              <h2
                style={{
                  fontFamily: headingFont,
                  fontWeight: headingWeight,
                  color: navyColor,
                }}
                className="text-2xl sm:text-4xl leading-snug"
              >
                {aboutCfg.founder.headline}
              </h2>
              <p
                className="text-sm sm:text-base font-bold leading-relaxed"
                style={{ color: bodyColor }}
              >
                {aboutCfg.founder.subheadline}
              </p>
            </motion.div>

            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start"
            >
              {/* Authentic Solo Portrait of Eng. Hossam Bassiouny */}
              <motion.div {...KINETIC_SCALE_IN} className="lg:col-span-5 space-y-4">
                <div className="rounded-3xl overflow-hidden border-2 border-[#DFD2BA] dark:border-[#243963] shadow-2xl bg-[#0B152B] transition-transform duration-500 hover:-translate-y-1">
                  <img
                    src={aboutCfg.founder.imageUrl || '/assets/about/founder-hossam-portrait.jpg'}
                    alt="المهندس حسام بسيوني — مؤسس الشمس كرافت وتايجوس وصاحب رؤية منظومة الشمساوية"
                    className="w-full h-auto object-cover"
                    loading="lazy"
                  />
                </div>
                <div className={`rounded-2xl border p-5 space-y-1 ${surfaceCardClass}`}>
                  <h3
                    style={{
                      fontFamily: headingFont,
                      fontWeight: headingWeight,
                      color: navyColor,
                    }}
                    className="text-xl sm:text-2xl"
                  >
                    {aboutCfg.founder.founderName}
                  </h3>
                  <p className="text-sm font-extrabold" style={{ color: accentColor }}>
                    {aboutCfg.founder.founderTitle}
                  </p>
                </div>
              </motion.div>

              {/* Grounded Human Story & Four Perspectives */}
              <div className="lg:col-span-7 space-y-6">
                <div
                  className="space-y-4 text-sm sm:text-base font-semibold leading-8"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.founder.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                {/* Four Perspectives */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {aboutCfg.founder.lenses.map((item) => (
                    <div
                      key={item.lens}
                      className={`rounded-2xl border p-4 space-y-1.5 transition hover:border-[#EA580C] ${surfaceCardClass}`}
                    >
                      <h4 className="text-sm font-black" style={{ color: accentColor }}>
                        {item.lens}
                      </h4>
                      <p
                        className="text-xs sm:text-sm font-semibold leading-7"
                        style={{ color: bodyColor }}
                      >
                        {item.text}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Personal Quote */}
                <blockquote
                  className="rounded-2xl bg-[#F3EBD9] dark:bg-[#101E3A] border border-[#DFD2BA] dark:border-[#253B63] border-r-4 p-6 space-y-3 shadow-xs"
                  style={{ borderRightColor: accentColor }}
                >
                  <p
                    className="text-sm sm:text-base font-bold leading-8"
                    style={{ color: navyColor }}
                  >
                    {aboutCfg.founder.quote}
                  </p>
                  <footer className="text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                    — {aboutCfg.founder.founderName}
                  </footer>
                </blockquote>
              </div>
            </motion.div>

            <SectionInteractiveFooter
              sectionId="founder"
              isOpen={Boolean(openAccordions.founder)}
              onToggle={() => toggleAccordion('founder')}
              moreTitle={aboutCfg.founder.moreTitle}
              moreDetails={aboutCfg.founder.moreDetails}
              ctaLabel={aboutCfg.founder.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم الرابع: تايجوس (Tygos) – التكنولوجيا لخدمة الرؤية          */}
        {/* ================================================================= */}
        <section className={`relative overflow-hidden py-16 sm:py-24 border-b ${warmBandClass}`}>
          {renderTranslucentBg(aboutCfg.tygos.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center"
            >
              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-2">
                  <p className="text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                    {aboutCfg.tygos.eyebrow}
                  </p>
                  <h2
                    style={{
                      fontFamily: headingFont,
                      fontWeight: headingWeight,
                      color: navyColor,
                    }}
                    className="text-2xl sm:text-4xl leading-snug"
                  >
                    {aboutCfg.tygos.headline}
                  </h2>
                  <p
                    className="text-sm sm:text-base font-bold leading-relaxed"
                    style={{ color: bodyColor }}
                  >
                    {aboutCfg.tygos.subheadline}
                  </p>
                </div>

                <div
                  className="space-y-4 text-sm sm:text-base font-semibold leading-8"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.tygos.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                {/* Core Sectors */}
                <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCardClass}`}>
                  <p className="text-xs font-black" style={{ color: accentColor }}>
                    من أهم المجالات اللي بنركز عليها:
                  </p>
                  <ul className="space-y-2 text-sm font-bold" style={{ color: bodyColor }}>
                    {aboutCfg.tygos.sectors.map((sec, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span
                          className="mt-2 w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: idx === 0 ? accentColor : navyColor }}
                        />
                        <span>{sec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Three Engineering Perspectives */}
                <div className="space-y-3">
                  <p className="text-sm font-black" style={{ color: navyColor }}>
                    فلسفتنا في تطوير الحلول التقنية بتجمع بين ثلاثة مناظير أساسية:
                  </p>
                  <div className="space-y-2.5">
                    {aboutCfg.tygos.perspectives.map((p) => (
                      <div key={p.title} className={`rounded-xl border p-3.5 ${surfaceCardClass}`}>
                        <span className="block text-sm font-black" style={{ color: accentColor }}>
                          {p.title}
                        </span>
                        <span
                          className="block text-xs sm:text-sm font-semibold mt-0.5 leading-7"
                          style={{ color: bodyColor }}
                        >
                          {p.desc}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <p
                  className="text-sm sm:text-base font-extrabold leading-8"
                  style={{ color: navyColor }}
                >
                  {aboutCfg.tygos.closingLine}
                </p>
              </div>

              <motion.div {...KINETIC_SCALE_IN} className="lg:col-span-6">
                <div className="rounded-3xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-2xl bg-[#0B152B] transition-transform duration-500 hover:-translate-y-1">
                  <img
                    src={aboutCfg.tygos.imageUrl || '/assets/about/tygos-craft-tech.jpg'}
                    alt="التكنولوجيا في خدمة الحرف اليدوية — ورشة مصرية معاصرة تجمع أدوات العمل اليدوي والحلول الرقمية"
                    className="w-full aspect-[4/3] object-cover"
                    loading="lazy"
                  />
                </div>
              </motion.div>
            </motion.div>

            <SectionInteractiveFooter
              sectionId="tygos"
              isOpen={Boolean(openAccordions.tygos)}
              onToggle={() => toggleAccordion('tygos')}
              moreTitle={aboutCfg.tygos.moreTitle}
              moreDetails={aboutCfg.tygos.moreDetails}
              ctaLabel={aboutCfg.tygos.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم الخامس: القلب الحقيقي للمنظومة – عيلة الشمساوية             */}
        {/* الصورة الجماعية مع لافتة العيلة (وأيضاً صورة OG للرابط!)          */}
        {/* ================================================================= */}
        <section className="relative py-20 sm:py-28 bg-[#0B152B] text-[#FAF6EE] overflow-hidden">
          {renderTranslucentBg(aboutCfg.familyHeart.bgImageUrl, true)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Section Header */}
            <motion.div {...KINETIC_SLIDE_UP} className="max-w-4xl mx-auto text-center space-y-4">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-[#F97316]">
                <HandHeart className="w-4 h-4" />
                <span>{aboutCfg.familyHeart.eyebrow}</span>
              </div>
              <h2
                style={{ fontFamily: headingFont, fontWeight: headingWeight }}
                className="text-3xl sm:text-5xl leading-[1.22] text-[#FAF6EE]"
              >
                {aboutCfg.familyHeart.headline}{' '}
                <span className="text-[#F97316]">{aboutCfg.familyHeart.headlineHighlight}</span>
              </h2>
              <p className="text-sm sm:text-lg font-bold text-[#F3EBD9]">
                {aboutCfg.familyHeart.subheadline}
              </p>
              <EgyptianHairlineDivider dark accentHex={accentColor} />
            </motion.div>

            {/* Monumental Wide Authentic Family Group Photo with Banner */}
            <motion.div
              {...KINETIC_SCALE_IN}
              className="rounded-3xl overflow-hidden border-2 border-[#EA580C]/50 shadow-2xl bg-[#101E3A]"
            >
              <img
                src={aboutCfg.familyHeart.imageUrl || '/assets/about/family-group-og.png'}
                alt="أفراد عيلة الشمساوية مع المهندس حسام بسيوني — إحنا مش بنبني منصة إحنا بنبني عيلة كلنا في ضهر بعض"
                className="w-full h-auto object-cover"
                loading="lazy"
              />
            </motion.div>

            {/* The 5 Human Roles in Our Family */}
            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
            >
              {aboutCfg.familyHeart.roles.map((item) => (
                <div
                  key={item.role}
                  className="rounded-2xl bg-[#101E3A]/95 border border-[#F3EBD9]/20 p-5 space-y-2 transition hover:border-[#F97316]"
                >
                  <span className="inline-block text-sm font-black text-[#F97316]">
                    {item.role}
                  </span>
                  <p className="text-xs sm:text-sm font-semibold leading-7 text-[#F1F5F9]">
                    {item.line}
                  </p>
                </div>
              ))}
            </motion.div>

            {/* Deep Family Philosophy Copy */}
            <motion.div
              {...KINETIC_SLIDE_UP}
              className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 text-sm sm:text-base font-semibold leading-8 text-[#F1F5F9]"
            >
              {aboutCfg.familyHeart.bodyParagraphs.map((para, idx) => (
                <div key={idx} className="space-y-4">
                  <p>{para}</p>
                </div>
              ))}
            </motion.div>

            {/* Monumental Visual Statement */}
            <motion.div
              {...KINETIC_SCALE_IN}
              className="max-w-4xl mx-auto rounded-3xl bg-gradient-to-l from-[#162647] via-[#101E3A] to-[#162647] border border-[#EA580C]/60 px-6 py-8 sm:px-10 sm:py-10 text-center space-y-3 shadow-xl"
            >
              <p
                style={{ fontFamily: headingFont, fontWeight: headingWeight }}
                className="text-2xl sm:text-4xl leading-snug text-[#FAF6EE]"
              >
                {aboutCfg.familyHeart.monumentStatement}{' '}
                <span className="text-[#F97316]">{aboutCfg.familyHeart.monumentHighlight}</span>
              </p>
            </motion.div>

            <SectionInteractiveFooter
              sectionId="familyHeart"
              isOpen={Boolean(openAccordions.familyHeart)}
              onToggle={() => toggleAccordion('familyHeart')}
              moreTitle={aboutCfg.familyHeart.moreTitle}
              moreDetails={aboutCfg.familyHeart.moreDetails}
              ctaLabel={aboutCfg.familyHeart.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              darkSection={true}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم السادس: عيلتنا بتكبر بإيه؟ (7 وحدات حقيقية موجودة بالفعل)  */}
        {/* ================================================================= */}
        <section className="relative py-16 sm:py-24 border-b border-[#E2D4BA] dark:border-[#1B2C4D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <motion.div {...KINETIC_SLIDE_UP} className="max-w-3xl space-y-3">
              <p className="text-xs sm:text-sm font-black" style={{ color: accentColor }}>
                {aboutCfg.ecosystem.eyebrow}
              </p>
              <h2
                style={{
                  fontFamily: headingFont,
                  fontWeight: headingWeight,
                  color: navyColor,
                }}
                className="text-2xl sm:text-4xl leading-snug"
              >
                {aboutCfg.ecosystem.headline}
              </h2>
              <p
                className="text-sm sm:text-base font-semibold leading-8"
                style={{ color: bodyColor }}
              >
                {aboutCfg.ecosystem.subheadline}
              </p>
            </motion.div>

            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
            >
              {ecosystemUnits.map((unit) => {
                const IconComponent = unit.visualType === 'icon' ? unit.icon : null;
                return (
                  <article
                    key={unit.id}
                    className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#EA580C] ${surfaceCardClass}`}
                  >
                    <div className="space-y-4">
                      {unit.visualType === 'asset' ? (
                        <div className="w-16 h-16 rounded-2xl bg-[#0B152B] border border-[#EA580C]/40 p-1.5 flex items-center justify-center">
                          <img
                            src={unit.assetSrc}
                            alt={unit.assetAlt}
                            className="w-full h-full object-contain"
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div
                          className="w-12 h-12 rounded-2xl bg-[#F3EBD9] dark:bg-[#162647] border border-[#DFD2BA] dark:border-[#243963] flex items-center justify-center"
                          style={{ color: accentColor }}
                        >
                          {IconComponent && <IconComponent className="w-6 h-6" />}
                        </div>
                      )}

                      <div className="space-y-2">
                        <h3 className="text-lg font-black" style={{ color: navyColor }}>
                          {unit.title}
                        </h3>
                        <p
                          className="text-sm font-semibold leading-7"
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
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black hover:underline cursor-pointer"
                      >
                        <span>{unit.actionLabel}</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </motion.div>

            <SectionInteractiveFooter
              sectionId="ecosystem"
              isOpen={Boolean(openAccordions.ecosystem)}
              onToggle={() => toggleAccordion('ecosystem')}
              moreTitle={aboutCfg.ecosystem.moreTitle}
              moreDetails={aboutCfg.ecosystem.moreDetails}
              ctaLabel={aboutCfg.ecosystem.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم السابع: رؤيتنا للمستقبل                                     */}
        {/* ================================================================= */}
        <section className={`relative overflow-hidden py-16 sm:py-24 border-b ${warmBandClass}`}>
          {renderTranslucentBg(aboutCfg.vision.bgImageUrl)}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <motion.div
              {...KINETIC_SLIDE_UP}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
            >
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2">
                  <div
                    className="inline-flex items-center gap-2 text-xs sm:text-sm font-black"
                    style={{ color: accentColor }}
                  >
                    <Compass className="w-4 h-4" />
                    <span>{aboutCfg.vision.eyebrow}</span>
                  </div>
                  <h2
                    style={{
                      fontFamily: headingFont,
                      fontWeight: headingWeight,
                      color: navyColor,
                    }}
                    className="text-2xl sm:text-4xl leading-snug"
                  >
                    {aboutCfg.vision.headline}
                  </h2>
                  <p
                    className="text-sm sm:text-base font-bold leading-relaxed"
                    style={{ color: bodyColor }}
                  >
                    {aboutCfg.vision.subheadline}
                  </p>
                </div>

                <div
                  className="space-y-4 text-sm sm:text-base font-semibold leading-8"
                  style={{ color: bodyColor }}
                >
                  {aboutCfg.vision.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>

                <ul className="space-y-2.5 text-sm font-bold" style={{ color: navyColor }}>
                  {aboutCfg.vision.dreams.map((dream) => (
                    <li key={dream} className="flex items-start gap-2.5">
                      <Sparkles
                        className="w-4 h-4 shrink-0 mt-1"
                        style={{ color: accentColor }}
                      />
                      <span>{dream}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <motion.div {...KINETIC_SCALE_IN} className="lg:col-span-7">
                <div className="rounded-3xl overflow-hidden border border-[#DFD2BA] dark:border-[#243963] shadow-2xl bg-[#0B152B] transition-transform duration-500 hover:-translate-y-1">
                  <img
                    src={aboutCfg.vision.imageUrl || '/assets/about/future-vision.jpg'}
                    alt="فنانين ومبدعين مصريين يتطلعون لمستقبل أكبر من الحدود — عيلة الشمساوية"
                    className="w-full aspect-[16/10] object-cover"
                    loading="lazy"
                  />
                </div>
              </motion.div>
            </motion.div>

            <SectionInteractiveFooter
              sectionId="vision"
              isOpen={Boolean(openAccordions.vision)}
              onToggle={() => toggleAccordion('vision')}
              moreTitle={aboutCfg.vision.moreTitle}
              moreDetails={aboutCfg.vision.moreDetails}
              ctaLabel={aboutCfg.vision.ctaLabel}
              onCtaClick={handleJoinFamilyTracked}
              onLoginClick={onOpenLogin}
              isDarkMode={isDarkMode}
              accentColor={accentColor}
              headlineColor={navyColor}
              bodyColor={bodyColor}
            />
          </div>
        </section>

        {/* ================================================================= */}
        {/* القسم الثامن: الدعوة الختامية للانضمام للعيلة                     */}
        {/* ================================================================= */}
        <section className="py-20 sm:py-28">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              {...KINETIC_SCALE_IN}
              className="rounded-3xl bg-[#0B152B] text-[#FAF6EE] border-2 border-[#EA580C]/50 px-6 py-12 sm:px-12 sm:py-16 text-center space-y-7 shadow-2xl"
            >
              <div className="flex justify-center">
                <AlShamsBrandLogo size="md" isDark={true} />
              </div>

              <div className="space-y-3 max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-[#F97316]">
                  <Users className="w-4 h-4" />
                  <span>{aboutCfg.finalInvitation.eyebrow}</span>
                </div>
                <h2
                  style={{ fontFamily: headingFont, fontWeight: headingWeight }}
                  className="text-3xl sm:text-5xl leading-tight text-[#FAF6EE]"
                >
                  {aboutCfg.finalInvitation.headline}{' '}
                  <span className="text-[#F97316]">
                    {aboutCfg.finalInvitation.headlineHighlight}
                  </span>
                </h2>
                <div className="space-y-3 text-sm sm:text-base font-semibold leading-8 text-[#F1F5F9]">
                  {aboutCfg.finalInvitation.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleJoinFamilyTracked}
                  style={{ backgroundColor: accentColor }}
                  className="px-7 py-4 rounded-xl hover:brightness-110 text-white text-sm sm:text-base font-black inline-flex items-center gap-2 transition active:scale-[0.98] shadow-lg cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{aboutCfg.finalInvitation.primaryCtaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onJoinSupplier}
                  className="px-6 py-4 rounded-xl bg-[#FAF6EE] hover:bg-[#F3EBD9] text-[#0B152B] text-sm font-black inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Truck className="w-4 h-4 text-[#EA580C]" />
                  <span>{aboutCfg.finalInvitation.supplierCtaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenMarket}
                  className="px-6 py-4 rounded-xl border border-[#F3EBD9]/35 hover:border-[#F97316] text-[#FAF6EE] text-sm font-black inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Store className="w-4 h-4 text-[#F97316]" />
                  <span>{aboutCfg.finalInvitation.marketCtaLabel}</span>
                </button>
              </div>

              {/* Final Section Expandable Quick Start Accordion */}
              <div className="pt-4 text-right max-w-3xl mx-auto">
                <SectionInteractiveFooter
                  sectionId="finalInvitation"
                  isOpen={Boolean(openAccordions.finalInvitation)}
                  onToggle={() => toggleAccordion('finalInvitation')}
                  moreTitle={aboutCfg.finalInvitation.moreTitle}
                  moreDetails={aboutCfg.finalInvitation.moreDetails}
                  ctaLabel="ابدأ التسجيل المجاني الآن"
                  onCtaClick={handleJoinFamilyTracked}
                  onLoginClick={onOpenLogin}
                  darkSection={true}
                  isDarkMode={isDarkMode}
                  accentColor={accentColor}
                  headlineColor={navyColor}
                  bodyColor={bodyColor}
                />
              </div>
            </motion.div>
          </div>
        </section>
      </main>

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
