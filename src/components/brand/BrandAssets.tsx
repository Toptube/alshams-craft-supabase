import React, { useState, useEffect } from 'react';
import { DEFAULT_BRAND_ASSETS, getStoredLandingCmsConfig } from '../../types/landingCms';

// Authentic Mascot Characters (100% Transparent Full-Body Characters)
export const falconAvatarImg = '/falcon_mascot_transparent.png';
export const shamousaAvatarImg = '/shamousa_mascot_transparent.png';
export const alshamsFalconArtisanImg = '/falcon_mascot_transparent.png';

// Brand & App Icons (The SH Monogram Falcon Icon)
export const brandIconLight = '/brand_icon_light.png';
export const brandIconDark = '/brand_icon_dark.png';
export const alshamsFalconEmblemImg = brandIconLight;

// Platform Calligraphy Logos (optional custom override; built-in crisp lockup used when empty)
export const brandLogoLight = '';
export const brandLogoDark = '';
export const alshamsOfficialBannerLogo = brandIconLight;

// Search / Thinking Toggle Icons (Verified Transparent Mascot Assets)
export const falconSearchIconImg = '/falcon_mascot_transparent.png';
export const shamousaSearchIconImg = '/shamousa_mascot_transparent.png';

export function useLandingBrandAssets() {
  const [assets, setAssets] = useState(() => {
    try {
      return getStoredLandingCmsConfig().brandAssets;
    } catch {
      return DEFAULT_BRAND_ASSETS;
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        setAssets(getStoredLandingCmsConfig().brandAssets);
      } catch {
        setAssets(DEFAULT_BRAND_ASSETS);
      }
    };
    window.addEventListener('alshams_landing_cms_updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('alshams_landing_cms_updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return assets;
}

export const AlShamsSunIcon: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 20 }) => (
  <span className={`inline-flex items-center justify-center select-none ${className}`} style={{ width: size, height: size, fontSize: size * 0.8 }}>
    ☀️
  </span>
);

/**
 * 1. الأيقونة المربعة الرسمية (Al-Shams Falcon Icon)
 * تبديل تلقائي فوري وسلس بين الوضع الفاتح والوضع الليلي وقابلة للتخصيص من السوبر أدمن
 */
export const AlShamsBrandIcon: React.FC<{
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  isDark?: boolean;
  alt?: string;
}> = ({ className = '', size = 'md', isDark, alt = 'أيقونة صقر الشمساوية' }) => {
  const assets = useLandingBrandAssets();
  const lightSrc = assets.brandIcon?.light || brandIconLight;
  const darkSrc = assets.brandIcon?.dark || brandIconDark;

  const sizeMap: Record<string, string> = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
    xl: 'w-20 h-20',
  };

  const isNumeric = typeof size === 'number';
  const dim = isNumeric ? '' : (sizeMap[size] || sizeMap.md);
  const inlineStyle = isNumeric ? { width: `${size}px`, height: `${size}px` } : undefined;

  if (isDark === true) {
    return (
      <img
        src={darkSrc}
        alt={alt}
        style={inlineStyle}
        className={`${dim} object-contain select-none shrink-0 drop-shadow-[0_0_12px_rgba(56,189,248,0.4)] ${className}`}
      />
    );
  }

  if (isDark === false) {
    return (
      <img
        src={lightSrc}
        alt={alt}
        style={inlineStyle}
        className={`${dim} object-contain select-none shrink-0 drop-shadow-xs ${className}`}
      />
    );
  }

  const hasExplicitDisplay = /\b(hidden|block|flex|inline-flex|inline-block|grid)\b/.test(className);
  return (
    <div
      style={inlineStyle}
      className={`relative ${dim} select-none shrink-0 ${hasExplicitDisplay ? '' : 'inline-flex'} items-center justify-center ${className}`}
    >
      <img
        src={lightSrc}
        alt={alt}
        className="w-full h-full object-contain dark:hidden select-none drop-shadow-xs"
      />
      <img
        src={darkSrc}
        alt={alt}
        className="w-full h-full object-contain hidden dark:block select-none drop-shadow-[0_0_12px_rgba(56,189,248,0.4)]"
      />
    </div>
  );
};

// Backward-compatible alias for AlShamsFalconEmblem
export const AlShamsFalconEmblem = AlShamsBrandIcon;

const isStaleDeletedAsset = (url?: string): boolean => {
  if (!url || !url.trim()) return true;
  return url.includes('/assets/aistudio/platform_logo_');
};

export const AlShamsBrandLogo: React.FC<{
  className?: string;
  maxWidth?: number | string;
  maxHeight?: number | string;
  size?: string;
  showSubtitle?: boolean;
  isDark?: boolean;
  alt?: string;
}> = ({ className = '', maxWidth = 180, maxHeight, size, showSubtitle = false, isDark, alt = 'منظومة الشمساوية' }) => {
  const assets = useLandingBrandAssets();
  const [imgFailed, setImgFailed] = useState(false);

  const rawLight = assets.platformLogo?.light || brandLogoLight;
  const rawDark = assets.platformLogo?.dark || brandLogoDark;
  const lightSrc = isStaleDeletedAsset(rawLight) ? '' : rawLight;
  const darkSrc = isStaleDeletedAsset(rawDark) ? '' : rawDark;

  useEffect(() => {
    setImgFailed(false);
  }, [lightSrc, darkSrc]);

  let effectiveMaxWidth = maxWidth;
  if (size === 'sm') effectiveMaxWidth = 135;
  else if (size === 'md') effectiveMaxWidth = 175;
  else if (size === 'lg') effectiveMaxWidth = 240;

  const maxWStyle = typeof effectiveMaxWidth === 'number' ? `${effectiveMaxWidth}px` : effectiveMaxWidth;
  const maxHStyle = maxHeight !== undefined ? (typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight) : undefined;
  const sizeClasses = maxHStyle ? 'w-auto h-auto max-w-full' : 'w-full max-w-full h-auto';

  const activeCustomSrc = isDark === true ? darkSrc : isDark === false ? lightSrc : (lightSrc || darkSrc);
  const hasExplicitDisplay = /\b(hidden|block|flex|inline-flex|inline-block|grid)\b/.test(className);

  // Built-in crisp brand lockup (never shows a broken image icon)
  if (imgFailed || !activeCustomSrc) {
    const iconSize = size === 'sm' ? 'xs' : size === 'lg' ? 'md' : 'sm';
    const titleColor =
      isDark === true
        ? 'text-amber-200'
        : isDark === false
        ? 'text-[#0C1427]'
        : 'text-[#0C1427] dark:text-amber-200';
    const subColor =
      isDark === true
        ? 'text-amber-400/75'
        : isDark === false
        ? 'text-[#64748B]'
        : 'text-[#64748B] dark:text-amber-300/75';
    return (
      <div
        style={{ maxWidth: maxWStyle }}
        className={`${hasExplicitDisplay ? '' : 'inline-flex'} items-center justify-center gap-2.5 select-none shrink-0 ${className}`}
        aria-label={alt}
      >
        <AlShamsBrandIcon size={iconSize} isDark={isDark} alt={alt} />
        <div className="text-right leading-tight">
          <span className={`block text-base sm:text-lg font-black tracking-tight whitespace-nowrap ${titleColor}`}>
            منظومة الشمساوية
          </span>
          {(showSubtitle || size === 'lg' || (typeof maxWidth === 'number' && maxWidth >= 200)) && (
            <span className={`block text-[10px] font-bold tracking-[0.14em] uppercase whitespace-nowrap ${subColor}`}>
              ALSHAMSAWIYAH
            </span>
          )}
        </div>
      </div>
    );
  }

  if (isDark === true) {
    return (
      <img
        src={darkSrc || lightSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ maxWidth: maxWStyle, ...(maxHStyle ? { maxHeight: maxHStyle } : {}) }}
        className={`${sizeClasses} bg-transparent object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  if (isDark === false) {
    return (
      <img
        src={lightSrc || darkSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ maxWidth: maxWStyle, ...(maxHStyle ? { maxHeight: maxHStyle } : {}) }}
        className={`${sizeClasses} bg-transparent object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{ maxWidth: maxWStyle }}
      className={`relative ${maxHStyle ? 'w-auto' : 'w-full'} bg-transparent ${hasExplicitDisplay ? '' : 'inline-flex'} items-center justify-center select-none shrink-0 ${className}`}
    >
      <img
        src={lightSrc || darkSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={maxHStyle ? { maxHeight: maxHStyle } : undefined}
        className={`${sizeClasses} bg-transparent object-contain dark:hidden select-none`}
      />
      <img
        src={darkSrc || lightSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={maxHStyle ? { maxHeight: maxHStyle } : undefined}
        className={`${sizeClasses} bg-transparent object-contain hidden dark:block select-none`}
      />
    </div>
  );
};

// Aliases for platform logo
export const AlShamsPlatformLogo = AlShamsBrandLogo;
export const PlatformLogo = AlShamsBrandLogo;

// EXCLUSIVE FALCON MASCOT FOR "صقر الشمساوية AI" (Seamless Transparent Light/Dark)
export const FalconMascotAvatar: React.FC<{
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  statusDot?: boolean;
  fit?: 'contain' | 'cover' | 'top';
}> = ({ className = '', size = 'md', statusDot = true }) => {
  const assets = useLandingBrandAssets();
  const lightSrc = assets.falconMascot?.light || falconAvatarImg;
  const darkSrc = assets.falconMascot?.dark || falconAvatarImg;

  const sizeMap = {
    xs: 'w-7 h-7',
    sm: 'w-9 h-9',
    md: 'w-11 h-11',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24',
    '2xl': 'w-32 h-32',
  };

  return (
    <div className={`relative ${sizeMap[size]} flex-shrink-0 inline-flex items-center justify-center ${className}`}>
      <img
        src={lightSrc}
        alt="صقر الشمساوية AI"
        className="w-full h-full object-contain dark:hidden select-none filter drop-shadow-md"
      />
      <img
        src={darkSrc}
        alt="صقر الشمساوية AI"
        className="w-full h-full object-contain hidden dark:block select-none filter drop-shadow-md"
      />
      {statusDot && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white dark:border-stone-900"></span>
        </span>
      )}
    </div>
  );
};

// EXCLUSIVE SHAMOUSA MASCOT FOR "شموسة — مديرة أعمال الورشة" (Seamless Transparent Light/Dark)
export const ShamousaMascotAvatar: React.FC<{
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  statusDot?: boolean;
  fit?: 'contain' | 'cover' | 'top';
}> = ({ className = '', size = 'md', statusDot = true }) => {
  const assets = useLandingBrandAssets();
  const lightSrc = assets.shamousaMascot?.light || shamousaAvatarImg;
  const darkSrc = assets.shamousaMascot?.dark || shamousaAvatarImg;

  const sizeMap = {
    xs: 'w-7 h-7',
    sm: 'w-9 h-9',
    md: 'w-11 h-11',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24',
    '2xl': 'w-32 h-32',
  };

  return (
    <div className={`relative ${sizeMap[size]} flex-shrink-0 inline-flex items-center justify-center ${className}`}>
      <img
        src={lightSrc}
        alt="شموسة مديرة أعمال الورشة"
        className="w-full h-full object-contain dark:hidden select-none filter drop-shadow-md"
      />
      <img
        src={darkSrc}
        alt="شموسة مديرة أعمال الورشة"
        className="w-full h-full object-contain hidden dark:block select-none filter drop-shadow-md"
      />
      {statusDot && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white dark:border-stone-900"></span>
        </span>
      )}
    </div>
  );
};

// Full-length seamless character components
export const FalconMascotFull: React.FC<{ className?: string; height?: number | string; alt?: string; isDark?: boolean }> = ({
  className = '',
  height = 180,
  alt = 'صقر الشمساوية',
  isDark,
}) => {
  const assets = useLandingBrandAssets();
  const lightSrc = assets.falconMascot?.light || falconAvatarImg;
  const darkSrc = assets.falconMascot?.dark || falconAvatarImg;
  if (isDark === true) {
    return (
      <img
        src={darkSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain select-none filter drop-shadow-xl inline-block ${className}`}
      />
    );
  }
  if (isDark === false) {
    return (
      <img
        src={lightSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain select-none filter drop-shadow-xl inline-block ${className}`}
      />
    );
  }
  return (
    <>
      <img
        src={lightSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain dark:hidden select-none filter drop-shadow-xl inline-block ${className}`}
      />
      <img
        src={darkSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain hidden dark:inline-block select-none filter drop-shadow-xl ${className}`}
      />
    </>
  );
};

export const ShamousaMascotFull: React.FC<{ className?: string; height?: number | string; alt?: string; isDark?: boolean }> = ({
  className = '',
  height = 180,
  alt = 'شَمّوسة',
  isDark,
}) => {
  const assets = useLandingBrandAssets();
  const lightSrc = assets.shamousaMascot?.light || shamousaAvatarImg;
  const darkSrc = assets.shamousaMascot?.dark || shamousaAvatarImg;
  if (isDark === true) {
    return (
      <img
        src={darkSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain select-none filter drop-shadow-xl inline-block ${className}`}
      />
    );
  }
  if (isDark === false) {
    return (
      <img
        src={lightSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain select-none filter drop-shadow-xl inline-block ${className}`}
      />
    );
  }
  return (
    <>
      <img
        src={lightSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain dark:hidden select-none filter drop-shadow-xl inline-block ${className}`}
      />
      <img
        src={darkSrc}
        alt={alt}
        style={{ height }}
        className={`object-contain hidden dark:inline-block select-none filter drop-shadow-xl ${className}`}
      />
    </>
  );
};

// DEDICATED ARTISAN PROFILE PICTURE COMPONENT
export const ArtisanAvatar: React.FC<{
  logoUrl?: string;
  artistName: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ logoUrl, artistName, size = 'md', className = '' }) => {
  const sizeMap = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-xl',
  };

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`لوجو ${artistName}`}
        className={`${sizeMap[size]} rounded-2xl object-contain bg-stone-100 dark:bg-stone-800 p-0.5 shadow-sm border border-stone-200 dark:border-stone-700 ${className}`}
      />
    );
  }

  // Fallback initial
  const initial = artistName ? artistName.trim().charAt(0) : 'ف';

  return (
    <div
      className={`${sizeMap[size]} rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 flex items-center justify-center font-black ${className}`}
    >
      <span>{initial}</span>
    </div>
  );
};
