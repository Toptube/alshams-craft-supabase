import React, { useEffect, useRef, useState } from 'react';
import { AlShamsBrandIcon } from '../brand/BrandAssets';
import { WorldLandingThemeSpec } from '../../lib/landingThemes';

export interface LandingBrandMarkProps {
  theme: WorldLandingThemeSpec;
  isEn?: boolean;
  showSubtitle?: boolean;
  onNavigateHome?: () => void;
}

export const LandingBrandMark: React.FC<LandingBrandMarkProps> = ({
  theme,
  isEn = false,
  showSubtitle = false,
  onNavigateHome,
}) => {
  const [flashTick, setFlashTick] = useState(0);
  const flashTimerRef = useRef<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced) {
      setIsFlashing(false);
      window.requestAnimationFrame(() => {
        setFlashTick((n) => n + 1);
        setIsFlashing(true);
      });
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setIsFlashing(false);
      }, 680);
    }

    if (typeof window !== 'undefined') {
      window.scrollTo({
        top: 0,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }

    if (onNavigateHome) {
      onNavigateHome();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isEn ? 'Al-Shamsawiya — Back to top' : 'الشمساوية — العودة لأعلى الصفحة'}
      className="group flex items-center gap-1 min-[375px]:gap-1.5 sm:gap-2 min-w-0 shrink-0 focus-visible:outline-none cursor-pointer text-start select-none"
    >
      <span className="inline-flex items-center justify-center shrink-0">
        <AlShamsBrandIcon
          size="sm"
          isDark={theme.isDarkTheme}
          className="w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 shrink-0"
        />
      </span>

      <span className="leading-none shrink-0 alshams-brand-mobile-enter">
        <span className="relative inline-block">
          <span
            key={flashTick}
            style={{
              color: theme.isDarkTheme ? '#FBBF24' : '#C2410C',
              fontSize: isEn
                ? 'clamp(0.7rem, 3.1vw, 1.25rem)'
                : 'clamp(0.74rem, 3.6vw, 1.38rem)',
            }}
            className={`alshams-brand-hover-target alshams-word-shine inline-block whitespace-nowrap leading-none font-black tracking-tight max-[374px]:!text-[11px] transition-transform duration-300 ease-out group-hover:scale-[1.02] ${
              isFlashing ? 'alshams-brand-click-flash' : ''
            }`}
          >
            {isEn ? 'Al-Shamsawiya' : 'الشمساوية'}
          </span>
          <span
            aria-hidden="true"
            style={{ backgroundColor: theme.accentBg || '#EA580C' }}
            className="alshams-brand-underline pointer-events-none absolute -bottom-1 inset-x-0 h-[2px] rounded-full origin-center scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
          />
        </span>

        {showSubtitle && (
          <span
            style={{ color: theme.mutedColor }}
            className="hidden xl:block text-[10px] font-bold whitespace-nowrap mt-0.5"
          >
            {isEn ? 'Workshops & Suppliers Cloud' : 'منظومة الورش والموردين'}
          </span>
        )}
      </span>
    </button>
  );
};

export default LandingBrandMark;
