import React from 'react';
import { ArrowLeft, ChevronDown, ExternalLink, MessageCircle } from 'lucide-react';
import {
  HeroCustomButton,
  HeroHorizontalAlign,
  HeroVerticalAlign,
  clampHeroOffset,
  clampHeroOpacity,
} from '../../types/heroLanding';

export interface DualLandingHeroSectionProps {
  desktopBg?: string;
  mobileBg?: string;
  fallbackDesktopBg?: string;
  fallbackMobileBg?: string;
  showBackgroundImage?: boolean;
  imageOpacity?: number; // 0..1 continuous
  verticalAlign?: HeroVerticalAlign;
  horizontalAlign?: HeroHorizontalAlign;
  textOffsetY?: number;
  textOffsetX?: number;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  primaryCtaLabel?: string;
  onPrimaryCtaClick?: () => void;
  extraButtons?: HeroCustomButton[];
  whatsappPhone?: string;
  onScrollToCatalog?: () => void;
  scrollCueLabel?: string;
  accentBg?: string;
  accentInk?: string;
  heroBgColor?: string;
  buttonRadiusClass?: string;
  headingFontFamily?: string;
  showNoirTopBeam?: boolean;
  /** Optional compact height for store covers when desired; defaults to full-screen landing hero */
  fullViewport?: boolean;
}

export const DualLandingHeroSection: React.FC<DualLandingHeroSectionProps> = ({
  desktopBg,
  mobileBg,
  fallbackDesktopBg,
  fallbackMobileBg,
  showBackgroundImage = true,
  imageOpacity = 0.88,
  verticalAlign = 'center',
  horizontalAlign = 'right',
  textOffsetY = 0,
  textOffsetX = 0,
  eyebrow,
  title,
  subtitle,
  primaryCtaLabel,
  onPrimaryCtaClick,
  extraButtons = [],
  whatsappPhone,
  onScrollToCatalog,
  scrollCueLabel = 'تصفح المعروضات',
  accentBg = '#EA580C',
  accentInk = '#FFFFFF',
  heroBgColor = '#0C1427',
  buttonRadiusClass = 'rounded-xl',
  headingFontFamily,
  showNoirTopBeam = false,
  fullViewport = true,
}) => {
  const cleanSrc = (raw?: string, fallback?: string) => {
    const s = String(raw || '').trim();
    if (s && !s.includes('/assets/aistudio/')) return s;
    return fallback || '';
  };

  const resolvedDesktopSrc = cleanSrc(desktopBg, fallbackDesktopBg);
  const resolvedMobileSrc = cleanSrc(mobileBg, fallbackMobileBg || resolvedDesktopSrc);
  const hasDesktopPhoto = showBackgroundImage && Boolean(resolvedDesktopSrc);
  const hasMobilePhoto = showBackgroundImage && Boolean(resolvedMobileSrc);
  const resolvedOpacity = clampHeroOpacity(imageOpacity, 0.88);
  const safeOffsetY = clampHeroOffset(textOffsetY);
  const safeOffsetX = clampHeroOffset(textOffsetX);

  const verticalJustifyClass =
    verticalAlign === 'top'
      ? 'justify-start'
      : verticalAlign === 'bottom'
      ? 'justify-end'
      : 'justify-center';

  const horizontalAlignClass =
    horizontalAlign === 'center'
      ? 'items-center text-center mx-auto'
      : horizontalAlign === 'left'
      ? 'items-end text-left mr-auto'
      : 'items-start text-right ml-auto';

  const handleExtraButtonClick = (btn: HeroCustomButton) => {
    if (btn.action === 'scroll_catalog') {
      (onScrollToCatalog || onPrimaryCtaClick)?.();
      return;
    }
    if (btn.action === 'whatsapp') {
      const cleanPhone = String(btn.url || whatsappPhone || '').replace(/\D+/g, '');
      if (cleanPhone) {
        const msg = encodeURIComponent(`أهلاً، أتواصل بخصوص ${title}`);
        window.location.href = `https://wa.me/${cleanPhone}?text=${msg}`;
      }
      return;
    }
    if (btn.action === 'url' && btn.url?.trim()) {
      const targetUrl = btn.url.trim();
      if (/^(https?:\/\/|\/|mailto:|tel:)/i.test(targetUrl)) {
        window.location.href = targetUrl;
      }
    }
  };

  const validExtraButtons = (extraButtons || []).filter((b) => b && b.label?.trim());

  return (
    <section className="w-full relative overflow-hidden" dir="rtl">
      <div
        style={{ backgroundColor: heroBgColor }}
        className={`relative w-full overflow-hidden ${
          fullViewport
            ? 'min-h-[calc(100svh-64px)] md:min-h-[calc(100svh-72px)] md:max-h-[840px]'
            : 'min-h-[72svh] md:min-h-[540px] md:max-h-[760px]'
        } flex flex-col ${verticalJustifyClass}`}
      >
        {showNoirTopBeam && (
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-1 z-20"
            style={{
              background: `linear-gradient(90deg, transparent 5%, ${accentBg} 50%, transparent 95%)`,
            }}
          />
        )}

        {/* Mobile 9:16 Portrait Full-Screen Background (< 768px) */}
        {hasMobilePhoto && (
          <img
            src={resolvedMobileSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            style={{ opacity: resolvedOpacity }}
            className="block md:hidden absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
          />
        )}

        {/* Desktop 16:9 Widescreen Full-Screen Background (>= 768px) */}
        {hasDesktopPhoto && (
          <img
            src={resolvedDesktopSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            style={{ opacity: resolvedOpacity }}
            className="hidden md:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
          />
        )}

        {/* Adaptive Readability Scrims */}
        {hasMobilePhoto && (
          <div
            aria-hidden="true"
            className={`block md:hidden absolute inset-0 pointer-events-none ${
              verticalAlign === 'top'
                ? 'bg-gradient-to-b from-black/80 via-black/35 to-black/15'
                : verticalAlign === 'center'
                ? 'bg-gradient-to-b from-black/35 via-black/55 to-black/55'
                : 'bg-gradient-to-t from-black/85 via-black/35 to-black/15'
            }`}
          />
        )}
        {hasDesktopPhoto && (
          <div
            aria-hidden="true"
            className={`hidden md:block absolute inset-0 pointer-events-none ${
              horizontalAlign === 'center'
                ? 'bg-gradient-to-b from-black/45 via-black/45 to-black/65'
                : horizontalAlign === 'left'
                ? 'bg-gradient-to-r from-black/80 via-black/40 to-black/10'
                : 'bg-gradient-to-l from-black/80 via-black/40 to-black/10'
            }`}
          />
        )}

        {/* Foreground Editorial Copy & Buttons */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 pt-14 pb-20 md:py-16">
          <div
            style={
              safeOffsetX !== 0 || safeOffsetY !== 0
                ? { transform: `translate(${safeOffsetX}px, ${safeOffsetY}px)` }
                : undefined
            }
            className={`flex flex-col gap-3.5 sm:gap-5 max-w-2xl transition-transform duration-150 ${horizontalAlignClass}`}
          >
            {eyebrow && (
              <p
                style={{
                  color: '#FDE68A',
                }}
                className="text-xs sm:text-sm font-black tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]"
              >
                {eyebrow}
              </p>
            )}

            <h1
              style={headingFontFamily ? { fontFamily: headingFontFamily } : undefined}
              className="text-3xl sm:text-4xl lg:text-5xl font-black leading-[1.2] text-balance text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]"
            >
              {title}
            </h1>

            {subtitle && (
              <p className="text-sm sm:text-base lg:text-lg leading-relaxed max-w-xl font-medium text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]">
                {subtitle}
              </p>
            )}

            {(primaryCtaLabel || validExtraButtons.length > 0) && (
              <div
                className={`pt-2 flex flex-wrap items-center gap-2.5 sm:gap-3 ${
                  horizontalAlign === 'center'
                    ? 'justify-center'
                    : horizontalAlign === 'left'
                    ? 'justify-end'
                    : 'justify-start'
                }`}
              >
                {primaryCtaLabel && (
                  <button
                    type="button"
                    onClick={onPrimaryCtaClick || onScrollToCatalog}
                    style={{
                      backgroundColor: accentBg,
                      color: accentInk,
                    }}
                    className={`px-6 py-3 sm:px-7 sm:py-3.5 ${buttonRadiusClass} hover:opacity-95 font-black text-sm sm:text-base inline-flex items-center gap-2 transition cursor-pointer active:scale-95 whitespace-nowrap shadow-xl`}
                  >
                    <span>{primaryCtaLabel}</span>
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {validExtraButtons.map((btn) => {
                  const variant = btn.variant || 'glass';
                  const btnStyle =
                    variant === 'primary'
                      ? { backgroundColor: accentBg, color: accentInk }
                      : undefined;
                  const variantCls =
                    variant === 'primary'
                      ? 'hover:opacity-95 shadow-lg'
                      : variant === 'outline'
                      ? 'bg-transparent hover:bg-white/15 text-white border-2 border-white/80'
                      : 'bg-white/18 hover:bg-white/28 text-white border border-white/35 backdrop-blur-md shadow-md';

                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleExtraButtonClick(btn)}
                      style={btnStyle}
                      className={`px-5 py-3 sm:px-6 sm:py-3.5 ${buttonRadiusClass} ${variantCls} font-black text-xs sm:text-sm inline-flex items-center gap-2 transition cursor-pointer active:scale-95 whitespace-nowrap`}
                    >
                      {btn.action === 'whatsapp' && <MessageCircle className="w-4 h-4 shrink-0" />}
                      {btn.action === 'url' && <ExternalLink className="w-3.5 h-3.5 shrink-0" />}
                      <span>{btn.label}</span>
                      {btn.action === 'scroll_catalog' && <ArrowLeft className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Scroll-Down Cue */}
        {onScrollToCatalog && (
          <button
            type="button"
            onClick={onScrollToCatalog}
            aria-label={scrollCueLabel}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/45 hover:bg-black/65 text-white/90 border border-white/25 backdrop-blur-sm text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
          >
            <span>{scrollCueLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
          </button>
        )}
      </div>
    </section>
  );
};
