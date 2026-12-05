import React, { useEffect, useState } from 'react';
import { Copy, Check, Sparkles, Tag, X, ArrowLeft, MessageCircle } from 'lucide-react';

export type WelcomeOfferMotion = 'slide-rtl' | 'slide-ltr' | 'fade' | 'spotlight-pulse';

export type WelcomeOfferTopBarBehavior = 'hide_after_close' | 'static_bar' | 'scrolling_bar';

export interface WelcomeOfferPopupConfig {
  enabled: boolean;
  badge?: string;
  headline: string;
  description?: string;
  rewardHighlight?: string;
  couponCode?: string;
  ctaLabel?: string;
  ctaAction?: 'close' | 'whatsapp' | 'scroll_products' | 'register' | 'login' | 'url';
  ctaUrl?: string;
  motion?: WelcomeOfferMotion;
  imageUrl?: string;
  /** Legacy boolean kept for backwards compatibility; prefer topBarBehavior */
  showTopBar?: boolean;
  /** Explicit admin choice for what happens after the visitor closes the popup */
  topBarBehavior?: WelcomeOfferTopBarBehavior;
}

interface WelcomeOfferPopupModalProps {
  storageKey: string;
  offer?: WelcomeOfferPopupConfig | null;
  accentBg?: string;
  accentInk?: string;
  surfaceBg?: string;
  inkColor?: string;
  mutedColor?: string;
  borderColor?: string;
  isDark?: boolean;
  isPreview?: boolean;
  forceOpen?: boolean;
  whatsappPhone?: string;
  onAction?: (action: NonNullable<WelcomeOfferPopupConfig['ctaAction']>, url?: string) => void;
  onDismiss?: () => void;
}

export const WelcomeOfferPopupModal: React.FC<WelcomeOfferPopupModalProps> = ({
  storageKey,
  offer,
  accentBg = '#EA580C',
  accentInk = '#FFFFFF',
  surfaceBg,
  inkColor,
  mutedColor,
  borderColor,
  isDark = false,
  isPreview = false,
  forceOpen = false,
  whatsappPhone,
  onAction,
  onDismiss,
}) => {
  const barDismissStorageKey = `alshams_welcome_offer_bar_dismissed_${storageKey}`;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [barDismissed, setBarDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(barDismissStorageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!offer?.enabled || !offer.headline?.trim()) {
      setOpen(false);
      return;
    }
    if (forceOpen) {
      setOpen(true);
      return;
    }
    if (isPreview) return;

    try {
      const seenKey = `alshams_welcome_offer_seen_${storageKey}`;
      if (sessionStorage.getItem(seenKey) === '1') return;
    } catch {}

    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [offer?.enabled, offer?.headline, storageKey, isPreview, forceOpen]);

  if (!offer?.enabled || !offer.headline?.trim()) return null;

  const resolvedTopBarBehavior: WelcomeOfferTopBarBehavior = offer.topBarBehavior
    ? offer.topBarBehavior
    : offer.showTopBar === true
    ? 'static_bar'
    : 'hide_after_close';

  const handleClose = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(`alshams_welcome_offer_seen_${storageKey}`, '1');
    } catch {}
    onDismiss?.();
  };

  const handleDismissBar = () => {
    setBarDismissed(true);
    try {
      sessionStorage.setItem(barDismissStorageKey, '1');
    } catch {}
  };

  const handleCopyCoupon = () => {
    if (!offer.couponCode?.trim()) return;
    try {
      navigator.clipboard?.writeText(offer.couponCode.trim());
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handlePrimaryAction = () => {
    const action = offer.ctaAction || 'close';
    handleClose();
    if (onAction) {
      onAction(action, offer.ctaUrl);
      return;
    }
    if (action === 'whatsapp' && whatsappPhone) {
      const clean = whatsappPhone.replace(/\D+/g, '');
      const msg = encodeURIComponent(
        `أهلاً، أريد الاستفادة من عرض: ${offer.headline}${offer.couponCode ? ` (كود: ${offer.couponCode})` : ''}`
      );
      window.location.href = `https://wa.me/${clean}?text=${msg}`;
    } else if (action === 'url' && offer.ctaUrl) {
      window.location.href = offer.ctaUrl;
    }
  };

  const motionClass =
    offer.motion === 'slide-ltr'
      ? 'alshams-anim-slide-ltr'
      : offer.motion === 'fade'
      ? 'alshams-anim-fade'
      : offer.motion === 'spotlight-pulse'
      ? 'alshams-anim-spotlight'
      : 'alshams-anim-slide-rtl';

  const cardBg = surfaceBg || (isDark ? '#111827' : '#FFFDF8');
  const textMain = inkColor || (isDark ? '#F8FAFC' : '#0F172A');
  const textSub = mutedColor || (isDark ? '#94A3B8' : '#475569');
  const cardBorder = borderColor || (isDark ? '#24355B' : '#E2D9C8');

  const shouldShowPostCloseBar =
    !open && !isPreview && !barDismissed && resolvedTopBarBehavior !== 'hide_after_close';

  return (
    <>
      {/* Optional post-close top reminder bar ONLY when admin explicitly enables static_bar or scrolling_bar */}
      {shouldShowPostCloseBar && (
        <div
          dir="rtl"
          style={{ backgroundColor: accentBg, color: accentInk }}
          className="w-full px-3 py-2 text-xs font-black flex items-center justify-between gap-2 relative z-30 border-b border-black/10"
        >
          {resolvedTopBarBehavior === 'scrolling_bar' ? (
            <div className="alshams-marquee-viewport flex-1" style={{ ['--marquee-duration' as any]: '22s' }}>
              <div className="alshams-marquee-track">
                <span>
                  {offer.headline}
                  {offer.rewardHighlight ? ` · ${offer.rewardHighlight}` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {offer.headline}
                  {offer.rewardHighlight ? ` · ${offer.rewardHighlight}` : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{offer.headline}</span>
              {offer.rewardHighlight && (
                <span className="px-2 py-0.5 rounded-md bg-black/20 text-[11px] shrink-0">
                  {offer.rewardHighlight}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {offer.couponCode && (
              <button
                type="button"
                onClick={handleCopyCoupon}
                className="px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{offer.couponCode}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDismissBar}
              aria-label="إغلاق الشريط"
              className="p-1 rounded-md hover:bg-black/15 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Welcome Offer Popup Modal */}
      {open && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[140] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overscroll-contain"
          onClick={handleClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: cardBg,
              color: textMain,
              borderColor: cardBorder,
            }}
            className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden relative ${motionClass}`}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="إغلاق العرض"
              style={{
                backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.88)',
                color: isDark ? '#F8FAFC' : '#0F172A',
              }}
              className="absolute top-3 left-3 z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-md hover:scale-105 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Optional Promo Header Image */}
            {offer.imageUrl && (
              <div className="relative h-44 w-full overflow-hidden">
                <img
                  src={offer.imageUrl}
                  alt={offer.headline}
                  className="w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(to top, ${cardBg} 5%, transparent 65%)`,
                  }}
                />
              </div>
            )}

            <div className="p-6 space-y-4 text-center">
              {/* Badge */}
              <div className="flex justify-center">
                <span
                  style={{ backgroundColor: `${accentBg}20`, color: accentBg }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{offer.badge?.trim() || 'عرض ترحيبي خاص لزوار الرابط'}</span>
                </span>
              </div>

              {/* Headline */}
              <h3 className="text-xl sm:text-2xl font-black leading-snug">
                {offer.headline}
              </h3>

              {/* Reward Highlight */}
              {offer.rewardHighlight && (
                <div
                  style={{ backgroundColor: `${accentBg}18`, borderColor: `${accentBg}45`, color: accentBg }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl border text-base sm:text-lg font-black"
                >
                  <Tag className="w-4 h-4" />
                  <span>{offer.rewardHighlight}</span>
                </div>
              )}

              {/* Description */}
              {offer.description && (
                <p style={{ color: textSub }} className="text-xs sm:text-sm font-bold leading-relaxed">
                  {offer.description}
                </p>
              )}

              {/* Coupon Box */}
              {offer.couponCode && (
                <div
                  style={{ borderColor: cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)' }}
                  className="rounded-2xl border border-dashed p-3 flex items-center justify-between gap-2"
                >
                  <div className="text-right">
                    <span style={{ color: textSub }} className="block text-[10px] font-bold">
                      كود الخصم الفوري
                    </span>
                    <span className="text-sm font-black tracking-wider font-mono">
                      {offer.couponCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    style={{ backgroundColor: accentBg, color: accentInk }}
                    className="px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
                  </button>
                </div>
              )}

              {/* Primary CTA */}
              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  style={{ backgroundColor: accentBg, color: accentInk }}
                  className="w-full py-3 px-4 rounded-2xl text-sm font-black inline-flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition cursor-pointer"
                >
                  {offer.ctaAction === 'whatsapp' ? (
                    <MessageCircle className="w-4 h-4" />
                  ) : (
                    <ArrowLeft className="w-4 h-4" />
                  )}
                  <span>{offer.ctaLabel?.trim() || 'استفد من العرض الآن'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  style={{ color: textSub }}
                  className="text-xs font-bold py-1 hover:opacity-80 cursor-pointer"
                >
                  تصفح المتجر أولاً
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
