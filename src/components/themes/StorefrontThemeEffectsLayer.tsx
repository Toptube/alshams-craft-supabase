import React, { useEffect } from 'react';
import type { StorefrontThemeSpec } from '../../lib/storefrontThemes';
import { buildThemeFontFamily, ensureThemeFontsLoaded } from '../../lib/themeFonts';
import {
  WelcomeOfferPopupConfig,
  WelcomeOfferPopupModal,
} from '../common/WelcomeOfferPopupModal';

interface StorefrontThemeEffectsLayerProps {
  scopeId: string;
  storageKey: string;
  theme: StorefrontThemeSpec;
  isPreview?: boolean;
  whatsappPhone?: string;
  onOfferAction?: (action: NonNullable<WelcomeOfferPopupConfig['ctaAction']>, url?: string) => void;
}

export const StorefrontThemeEffectsLayer: React.FC<StorefrontThemeEffectsLayerProps> = ({
  scopeId,
  storageKey,
  theme,
  isPreview = false,
  whatsappPhone,
  onOfferAction,
}) => {
  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const headingFont = buildThemeFontFamily(theme.displayFont, theme.enDisplayFont);
  const bodyFont = buildThemeFontFamily(theme.bodyFont, theme.enBodyFont);
  const headingWeight = theme.headingWeight || 800;
  const bodyWeight = theme.bodyWeight || 500;
  const headingScale = (theme.headingScale || 100) / 100;
  const bodyScale = (theme.bodyScale || 100) / 100;

  const enable3D = Boolean(theme.tilt3D || theme.motionMode === '3d');
  const enableKinetic = theme.motionMode === 'kinetic';
  const enableShine = Boolean(theme.shineEffect);

  const scopedCss = `
[data-alshams-scope="${scopeId}"] {
  font-family: ${bodyFont};
  ${bodyScale !== 1 ? `font-size: ${Math.round(bodyScale * 100)}%;` : ''}
}
[data-alshams-scope="${scopeId}"] h1,
[data-alshams-scope="${scopeId}"] h2,
[data-alshams-scope="${scopeId}"] h3 {
  font-family: ${headingFont};
  font-weight: ${headingWeight};
}
${
  headingScale !== 1
    ? `[data-alshams-scope="${scopeId}"] h1 { font-size: clamp(1.35rem, ${(2.35 * headingScale).toFixed(2)}rem, 4.2rem); }
[data-alshams-scope="${scopeId}"] h2 { font-size: clamp(1.15rem, ${(1.55 * headingScale).toFixed(2)}rem, 2.8rem); }`
    : ''
}
${
  bodyWeight !== 500
    ? `[data-alshams-scope="${scopeId}"] p { font-weight: ${bodyWeight}; }`
    : ''
}
${
  enable3D
    ? `[data-alshams-scope="${scopeId}"] article,
[data-alshams-scope="${scopeId}"] .artisan-card-hover {
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease !important;
  transform-style: preserve-3d;
}
[data-alshams-scope="${scopeId}"] article:hover,
[data-alshams-scope="${scopeId}"] .artisan-card-hover:hover {
  transform: perspective(900px) rotateX(2.8deg) rotateY(-2.8deg) translateY(-5px) scale(1.012) !important;
  box-shadow: 0 20px 42px -14px rgba(0, 0, 0, 0.24) !important;
}`
    : enableKinetic
    ? `[data-alshams-scope="${scopeId}"] article:hover {
  transform: translateY(-4px);
}`
    : theme.motionMode === 'static'
    ? `[data-alshams-scope="${scopeId}"] article,
[data-alshams-scope="${scopeId}"] .artisan-card-hover {
  transform: none !important;
}`
    : ''
}
${
  enableShine
    ? `[data-alshams-scope="${scopeId}"] article { position: relative; overflow: hidden; }
[data-alshams-scope="${scopeId}"] article::after {
  content: '';
  position: absolute;
  inset: 0;
  width: 42%;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
  transform: translateX(-140%) skewX(-20deg);
  pointer-events: none;
}
[data-alshams-scope="${scopeId}"] article:hover::after {
  animation: alshamsShineSweep 0.8s ease-out;
}`
    : ''
}
`;

  return (
    <>
      <style>{scopedCss}</style>
      <WelcomeOfferPopupModal
        storageKey={storageKey}
        offer={theme.welcomeOfferPopup}
        accentBg={theme.accentBg}
        accentInk={theme.accentInk}
        surfaceBg={theme.surfaceBg}
        inkColor={theme.inkColor}
        mutedColor={theme.mutedColor}
        borderColor={theme.borderColor}
        isDark={theme.isDarkTheme}
        isPreview={isPreview}
        whatsappPhone={whatsappPhone}
        onAction={onOfferAction}
      />
    </>
  );
};
