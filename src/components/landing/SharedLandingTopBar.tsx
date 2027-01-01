import React, { useEffect, useRef, useState } from 'react';
import { Layers, LogIn, Menu } from 'lucide-react';
import { AlShamsAudioPlayer, type AlShamsAudioPlayerHandle } from './AlShamsAudioPlayer';
import { LandingBrandMark } from './LandingBrandMark';
import { LandingSystemsDrawer } from './LandingSystemsShowcase';
import { AppDownloadMenuButton } from '../layout/AppDownloadMenuButton';
import { LiveSyncUpdateButton } from '../layout/LiveSyncUpdateButton';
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
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const internalAudioRef = useRef<AlShamsAudioPlayerHandle | null>(null);
  const activeAudioRef = externalAudioRef || internalAudioRef;
  const [isDrawerAudioPlaying, setIsDrawerAudioPlaying] = useState(false);

  const handleToggleAudio = () => {
    const handle = activeAudioRef.current;
    if (!handle) return;
    handle.togglePlay();
    setTimeout(() => {
      setIsDrawerAudioPlaying(Boolean(activeAudioRef.current?.isPlaying));
    }, 60);
  };

  const handleOpenDrawer = () => {
    setIsDrawerAudioPlaying(Boolean(activeAudioRef.current?.isPlaying));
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
        <div className="w-full max-w-7xl mx-auto px-1.5 min-[375px]:px-2 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1 min-[375px]:gap-1.5 sm:gap-4 min-w-0">
          {/* Zone 1 (Start): 3-Line Side Menu + Fluid Always-Visible Brand Mark */}
          <div className="flex items-center gap-1 min-[375px]:gap-1.5 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial">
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
              className={`w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-9 sm:h-9 ${theme.buttonRadius} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer`}
            >
              <Menu className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4 sm:w-[18px] sm:h-[18px]" />
            </button>

            <LandingBrandMark
              theme={theme}
              isEn={isEn}
              onNavigateHome={mode === 'funnel' ? onGoHome : undefined}
            />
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

          {/* Zone 3 (End): Minimal Uncluttered Controls — Live Sync/Update + Website-Only Download + Sign In */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LiveSyncUpdateButton
              buttonRadiusClass={theme.buttonRadius}
              sizeClass="w-8 h-8 sm:w-9 sm:h-9"
            />

            <AppDownloadMenuButton
              buttonStyle={{
                backgroundColor: theme.softSurfaceBg,
                borderColor: theme.borderColor,
                color: theme.inkColor,
              }}
              buttonRadiusClass={theme.buttonRadius}
              sizeClass="w-8 h-8 sm:w-9 sm:h-9"
            />

            <button
              type="button"
              onClick={onOpenLogin}
              aria-label={isEn ? 'Sign In' : 'تسجيل الدخول'}
              title={isEn ? 'Sign In' : 'تسجيل الدخول'}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`h-8 sm:h-9 px-2.5 sm:px-3.5 ${theme.buttonRadius} inline-flex items-center justify-center gap-1.5 text-xs font-black shrink-0 hover:opacity-90 transition cursor-pointer shadow-xs active:scale-95 whitespace-nowrap`}
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{isEn ? 'Sign In' : 'دخول'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Headless audio player (controlled via Side Drawer without cluttering top bar) */}
      {!isPreview && <AlShamsAudioPlayer ref={activeAudioRef} variant="headless" />}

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
          onToggleLanguage={handleQuickToggleLandingLang}
          onToggleTheme={onToggleTheme}
          onToggleAudio={!isPreview ? handleToggleAudio : undefined}
          isAudioPlaying={isDrawerAudioPlaying}
        />
      )}
    </>
  );
};
