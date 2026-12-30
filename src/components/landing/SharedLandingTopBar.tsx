import React, { useEffect, useRef, useState } from 'react';
import { Layers, Menu, Moon, Sun } from 'lucide-react';
import { AlShamsBrandIcon } from '../brand/BrandAssets';
import { AlShamsAudioPlayer, AlShamsAudioPlayerHandle } from './AlShamsAudioPlayer';
import { LandingSystemsDrawer } from './LandingSystemsShowcase';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { AppDownloadMenuButton } from '../layout/AppDownloadMenuButton';
import {
  LandingCmsConfig,
  getStoredLandingCmsConfig,
} from '../../types/landingCms';
import { useFeatureFlags } from '../../types/featureFlags';
import { syncPlatformSettingsFromCloud } from '../../services/marketplaceCartService';
import { setStoredLanguage, useTranslation } from '../../lib/i18n';
import { setStoredPublicLocale } from '../../lib/publicLocale';
import { resolveWorldLandingTheme, WorldLandingThemeSpec } from '../../lib/landingThemes';
import { buildThemeFontFamily, ensureThemeFontsLoaded } from '../../lib/themeFonts';

export interface ResolvedLandingVisualState {
  cms: LandingCmsConfig;
  theme: WorldLandingThemeSpec;
  headingFont: string;
  bodyFont: string;
  headingWeight: number;
  bodyWeight: number;
  isEn: boolean;
  isRTL: boolean;
}

/**
 * Shared hook so every dedicated landing page (/go/*, /free-calculator, etc.)
 * inherits the EXACT same Super Admin active Landing Page theme, colors, and fonts
 * as the main Landing Page.
 */
export function useSharedLandingTheme(
  isDarkMode = false,
  cmsOverride?: LandingCmsConfig
): ResolvedLandingVisualState {
  const { lang, dir } = useTranslation();
  const isEn = lang !== 'ar';
  const isRTL = !isEn && dir === 'rtl';
  const [liveCms, setLiveCms] = useState<LandingCmsConfig>(() => getStoredLandingCmsConfig());

  useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  useEffect(() => {
    if (cmsOverride) return;
    syncPlatformSettingsFromCloud()
      .then(() => setLiveCms(getStoredLandingCmsConfig()))
      .catch(() => {});
  }, [cmsOverride]);

  const cms = cmsOverride || liveCms;
  const design = cms.designConfig;
  const theme = resolveWorldLandingTheme(design?.activePreset, isDarkMode, design?.customColors);

  const headingFont = buildThemeFontFamily(
    design?.typography?.arHeadingFont || theme.defaultArHeadingFont,
    design?.typography?.enHeadingFont || theme.defaultEnHeadingFont
  );
  const bodyFont = buildThemeFontFamily(
    design?.typography?.arBodyFont || theme.defaultArBodyFont,
    design?.typography?.enBodyFont || theme.defaultEnBodyFont
  );

  return {
    cms,
    theme,
    headingFont,
    bodyFont,
    headingWeight: design?.typography?.headingWeight || 800,
    bodyWeight: design?.typography?.bodyWeight || 500,
    isEn,
    isRTL,
  };
}

interface SharedLandingTopBarProps {
  theme: WorldLandingThemeSpec;
  isEn?: boolean;
  isPreview?: boolean;
  /** 'main' shows anchor links on the main landing page; 'funnel' shows direct navigation across the platform */
  mode?: 'main' | 'funnel';
  activeNavKey?: 'calculator' | 'market' | 'suppliers_market' | 'funnel' | 'main' | 'about';
  audioPlayerRef?: React.RefObject<AlShamsAudioPlayerHandle | null>;
  onOpenSystemsDrawer?: () => void;
  onGoHome?: () => void;
  onOpenAbout?: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenRegisterSupplier?: () => void;
  onOpenMarketplace?: () => void;
  onOpenSuppliersMarket?: () => void;
  onOpenFreeCalculator?: () => void;
  onToggleTheme?: () => void;
}

export const SharedLandingTopBar: React.FC<SharedLandingTopBarProps> = ({
  theme,
  isEn: isEnProp,
  isPreview = false,
  mode = 'funnel',
  activeNavKey,
  audioPlayerRef: externalAudioRef,
  onOpenSystemsDrawer,
  onGoHome,
  onOpenAbout,
  onOpenLogin,
  onOpenRegister,
  onOpenRegisterSupplier,
  onOpenMarketplace,
  onOpenSuppliersMarket,
  onOpenFreeCalculator,
  onToggleTheme,
}) => {
  const { lang } = useTranslation();
  const isEn = typeof isEnProp === 'boolean' ? isEnProp : lang !== 'ar';
  const flags = useFeatureFlags();
  const internalAudioRef = useRef<AlShamsAudioPlayerHandle | null>(null);
  const activeAudioRef = externalAudioRef || internalAudioRef;
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);

  const handleOpenDrawer = () => {
    if (onOpenSystemsDrawer) onOpenSystemsDrawer();
    else setInternalDrawerOpen(true);
  };

  const handleQuickToggleLandingLang = () => {
    const next = isEn ? 'ar' : 'en';
    setStoredLanguage(next);
    setStoredPublicLocale(next);
  };

  const handleSupplierRegister = () => {
    if (onOpenRegisterSupplier) onOpenRegisterSupplier();
    else onOpenRegister();
  };

  return (
    <>
      <header
        style={{
          backgroundColor: theme.pageBg,
          borderColor: theme.borderColor,
        }}
        className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b backdrop-blur-md bg-opacity-95"
      >
        <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0">
          {/* Zone 1 (Start): 3-Line Side Menu + Crisp Brand Mark */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
            <button
              type="button"
              onClick={handleOpenDrawer}
              aria-label={isEn ? 'Systems menu and explorer' : 'القائمة الجانبية واستكشاف الأنظمة'}
              title={isEn ? 'Explore Systems' : 'القائمة الجانبية والأنظمة'}
              style={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              className={`w-8 h-8 sm:w-10 sm:h-10 ${theme.buttonRadius} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer`}
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {mode === 'main' ? (
              <a
                href="#top"
                aria-label={isEn ? 'Al-Shamsawiya' : 'منظومة الشمساوية'}
                className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink focus-visible:outline-none"
              >
                <AlShamsBrandIcon
                  size="sm"
                  isDark={theme.isDarkTheme}
                  className="w-8 h-8 sm:w-9 sm:h-9 shrink-0"
                />
                <div className="hidden md:block min-w-0 leading-tight">
                  <span
                    style={{ color: theme.inkColor }}
                    className="block text-sm sm:text-base font-black tracking-tight truncate"
                  >
                    {isEn ? 'Al-Shamsawiya' : 'الشمساوية'}
                  </span>
                </div>
              </a>
            ) : (
              <button
                type="button"
                onClick={onGoHome}
                aria-label={isEn ? 'Al-Shamsawiya' : 'منظومة الشمساوية'}
                className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink focus-visible:outline-none text-start cursor-pointer"
              >
                <AlShamsBrandIcon
                  size="sm"
                  isDark={theme.isDarkTheme}
                  className="w-8 h-8 sm:w-9 sm:h-9 shrink-0"
                />
                <div className="hidden md:block min-w-0 leading-tight">
                  <span
                    style={{ color: theme.inkColor }}
                    className="block text-sm sm:text-base font-black tracking-tight truncate"
                  >
                    {isEn ? 'Al-Shamsawiya' : 'الشمساوية'}
                  </span>
                </div>
              </button>
            )}
          </div>

          {/* Zone 2: Concise Single-Line Navigation Links (Desktop Only) */}
          <nav
            className="hidden lg:flex items-center gap-6 text-sm font-bold shrink-0"
            style={{ color: theme.mutedColor }}
          >
            <button
              type="button"
              onClick={handleOpenDrawer}
              style={{ color: theme.accentText }}
              className="inline-flex items-center gap-1.5 font-black hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>{isEn ? 'Explore Systems' : 'استكشف الأنظمة'}</span>
            </button>

            {mode === 'main' ? (
              <>
                <a href="#systems-explorer" className="hover:opacity-80 transition whitespace-nowrap shrink-0">
                  {isEn ? 'Workshops & Suppliers' : 'للورش والموردين'}
                </a>
                <a href="#packages" className="hover:opacity-80 transition whitespace-nowrap shrink-0">
                  {isEn ? 'Build Your Plan' : 'فصّل اشتراكك'}
                </a>
              </>
            ) : (
              <>
                {onGoHome && (
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isEn ? 'Main Platform' : 'المنظومة الرئيسية'}
                  </button>
                )}
                {onOpenFreeCalculator && (
                  <button
                    type="button"
                    onClick={onOpenFreeCalculator}
                    style={activeNavKey === 'calculator' ? { color: theme.inkColor } : undefined}
                    className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isEn ? 'Free Calculator' : 'حاسبة التسعير'}
                  </button>
                )}
              </>
            )}

            {flags.artisanMarketplaceEnabled && onOpenMarketplace && (
              <button
                type="button"
                onClick={onOpenMarketplace}
                style={activeNavKey === 'market' ? { color: theme.inkColor } : undefined}
                className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isEn ? 'Marketplace' : 'سوق الشمساوية'}
              </button>
            )}

            {mode === 'funnel' && flags.suppliersMarketplaceEnabled && onOpenSuppliersMarket && (
              <button
                type="button"
                onClick={onOpenSuppliersMarket}
                style={activeNavKey === 'suppliers_market' ? { color: theme.inkColor } : undefined}
                className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isEn ? 'Suppliers Market' : 'سوق الموردين'}
              </button>
            )}

            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                style={activeNavKey === 'about' ? { color: theme.accentText } : undefined}
                className="hover:opacity-80 transition whitespace-nowrap shrink-0 cursor-pointer font-black"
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

          {/* Zone 3 (End): "Start Free" + Sleek AR/EN Toggle + Day/Night + Audio */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenRegister}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`px-2.5 sm:px-5 h-8 sm:h-10 ${theme.buttonRadius} text-[11px] sm:text-sm font-black whitespace-nowrap shrink-0 hover:opacity-90 transition cursor-pointer shadow-xs`}
            >
              {isEn ? 'Start Free' : 'ابدأ مجاناً'}
            </button>

            <AppDownloadMenuButton
              buttonStyle={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              buttonRadiusClass={theme.buttonRadius}
              sizeClass="w-8 h-8 sm:w-10 sm:h-10"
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
              className={`h-8 sm:h-10 px-2 sm:px-3 ${theme.buttonRadius} border text-[11px] sm:text-xs font-black shrink-0 hover:opacity-85 transition cursor-pointer`}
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
                className={`w-8 h-8 sm:w-10 sm:h-10 ${theme.buttonRadius} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer`}
              >
                {theme.isDarkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}

            {!isPreview && (
              <PWAInstallButton
                variant="landing"
                buttonRadiusClass={theme.buttonRadius}
                buttonStyle={{
                  backgroundColor: theme.accentBg,
                  borderColor: theme.accentBg,
                  color: theme.accentInk,
                }}
              />
            )}

            {!isPreview && (
              <AlShamsAudioPlayer
                ref={activeAudioRef}
                variant="header_icon"
                buttonRadiusClass={theme.buttonRadius}
                buttonStyle={{
                  backgroundColor: theme.softSurfaceBg,
                  borderColor: theme.borderColor,
                  color: theme.inkColor,
                }}
              />
            )}
          </div>
        </div>
      </header>

      {/* Internal Systems Drawer when parent does not manage its own */}
      {!onOpenSystemsDrawer && (
        <LandingSystemsDrawer
          isOpen={internalDrawerOpen}
          onClose={() => setInternalDrawerOpen(false)}
          theme={theme}
          isEn={isEn}
          onStartArtisan={onOpenRegister}
          onStartSupplier={handleSupplierRegister}
          onOpenLogin={onOpenLogin}
          onOpenMarketplace={flags.artisanMarketplaceEnabled ? onOpenMarketplace : undefined}
          onOpenSuppliersMarket={flags.suppliersMarketplaceEnabled ? onOpenSuppliersMarket : undefined}
          onOpenAbout={onOpenAbout}
          onOpenPackages={() => {
            setInternalDrawerOpen(false);
            if (onGoHome) onGoHome();
          }}
        />
      )}
    </>
  );
};
