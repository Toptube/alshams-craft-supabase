import React, { useState } from 'react';
import { Image as ImageIcon, Wifi } from 'lucide-react';
import { useDataSaverMode } from '../../lib/dataSaverPrefs';

export interface SmartCatalogImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  fallbackSrc?: string;
}

/**
 * Network-aware image component for catalogs & marketplaces:
 * - On Wi-Fi or when Data Saver is OFF: renders full-resolution image seamlessly with lazy loading.
 * - When «الوضع الاقتصادي للباقة (Data Saver)» is ON over mobile data: defers remote high-res downloads
 *   until the user taps to load, protecting cellular data bundles.
 */
export const SmartCatalogImage: React.FC<SmartCatalogImageProps> = ({
  src,
  alt,
  className = '',
  fallbackSrc,
  onError,
  ...rest
}) => {
  const { deferHeavyMedia } = useDataSaverMode();
  const [revealed, setRevealed] = useState(false);

  const isLocalAsset =
    !src ||
    src.startsWith('/') ||
    src.startsWith('data:') ||
    src.startsWith('blob:');

  const shouldHold = deferHeavyMedia && !isLocalAsset && !revealed;

  if (shouldHold) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setRevealed(true);
        }}
        title="الوضع الاقتصادي للباقة مفعّل — اضغط لتحميل الصورة"
        className={`flex flex-col items-center justify-center gap-1.5 bg-[#E9E2D4] dark:bg-[#0D162E] text-[#475569] dark:text-[#94A3B8] hover:text-[#EA580C] dark:hover:text-[#FBBF24] transition cursor-pointer p-2 text-center ${className}`}
      >
        <div className="w-9 h-9 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center shadow-2xs">
          <ImageIcon className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
        </div>
        <span className="text-[10px] font-black leading-tight flex items-center gap-1">
          <Wifi className="w-3 h-3 shrink-0" />
          <span>اضغط لعرض الصورة</span>
        </span>
      </button>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      onError={(e) => {
        if (fallbackSrc && e.currentTarget.src !== fallbackSrc) {
          e.currentTarget.src = fallbackSrc;
        }
        onError?.(e);
      }}
      {...rest}
    />
  );
};

export default SmartCatalogImage;
