import React from 'react';
import { Check, Sparkles, Layers } from 'lucide-react';
import type { WorldLandingThemeSpec } from '../../lib/landingThemes';

interface LandingThemeCardThumbnailProps {
  theme: WorldLandingThemeSpec;
  isSelected: boolean;
  onSelect: () => void;
  onPreview?: () => void;
}

const CATEGORY_LABELS: Record<WorldLandingThemeSpec['category'], string> = {
  creative: 'إبداعية وفنية',
  saas: 'منصات وأعمال',
  product: 'إطلاق ومنتجات',
  contemporary: 'عصرية وحرفية',
};

export const LandingThemeCardThumbnail: React.FC<LandingThemeCardThumbnailProps> = ({
  theme,
  isSelected,
  onSelect,
  onPreview,
}) => {
  const isKinetic = theme.motionNature === 'kinetic';

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group rounded-2xl border overflow-hidden text-right transition-all duration-200 cursor-pointer flex flex-col justify-between ${
        isSelected
          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/35 shadow-lg bg-[#FFFDF8] dark:bg-[#0D162E]'
          : 'border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E] hover:border-[#EA580C] hover:shadow-md'
      }`}
    >
      {/* Visual Architectural Miniature Preview */}
      <div
        className="relative h-36 w-full overflow-hidden border-b"
        style={{
          backgroundColor: theme.pageBg,
          borderColor: theme.borderColor,
        }}
      >
        {/* Behind / Split / Foreground Hero Miniature */}
        {theme.heroPlacement === 'behind' ? (
          <>
            <img
              src={theme.previewImage}
              alt={theme.nameAr}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:scale-105 transition-transform duration-500"
            />
            <div
              className="absolute inset-0"
              style={{
                background: theme.isDarkTheme
                  ? `linear-gradient(135deg, ${theme.pageBg}E6 20%, ${theme.pageBg}85 100%)`
                  : `linear-gradient(135deg, ${theme.pageBg}EB 25%, ${theme.pageBg}99 100%)`,
              }}
            />
            <div className="relative z-10 h-full p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: theme.accentBg }}
                />
                <div className="flex items-center gap-1">
                  <span className="w-6 h-1.5 rounded-full opacity-40" style={{ backgroundColor: theme.inkColor }} />
                  <span className="w-8 h-3 rounded-md" style={{ backgroundColor: theme.accentBg }} />
                </div>
              </div>
              <div className="space-y-1.5 my-auto">
                <div
                  className="h-2.5 w-3/4 rounded-full"
                  style={{ backgroundColor: theme.inkColor }}
                />
                <div
                  className="h-1.5 w-1/2 rounded-full opacity-55"
                  style={{ backgroundColor: theme.inkColor }}
                />
                <div className="flex items-center gap-1.5 pt-1">
                  <span
                    className="h-4 w-14 rounded-md"
                    style={{ backgroundColor: theme.accentBg }}
                  />
                  <span
                    className="h-4 w-10 rounded-md border"
                    style={{ borderColor: theme.borderColor, backgroundColor: theme.surfaceBg }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-4 rounded-md border opacity-85"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  />
                ))}
              </div>
            </div>
          </>
        ) : theme.heroPlacement === 'split' ? (
          <div className="h-full p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.accentBg }} />
              <div className="flex items-center gap-1">
                <span className="w-5 h-1.5 rounded-full opacity-35" style={{ backgroundColor: theme.inkColor }} />
                <span className="w-7 h-2.5 rounded-md" style={{ backgroundColor: theme.accentBg }} />
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center flex-1">
              <div className="col-span-6 space-y-1.5">
                <div className="h-2.5 w-11/12 rounded-full" style={{ backgroundColor: theme.inkColor }} />
                <div className="h-1.5 w-3/4 rounded-full opacity-50" style={{ backgroundColor: theme.inkColor }} />
                <div className="h-4 w-14 rounded-md mt-1.5" style={{ backgroundColor: theme.accentBg }} />
              </div>
              <div
                className="col-span-6 h-20 rounded-xl overflow-hidden border shadow-sm"
                style={{ borderColor: theme.borderColor }}
              >
                <img
                  src={theme.previewImage}
                  alt={theme.nameAr}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full p-2.5 flex flex-col justify-between gap-1.5">
            <div className="text-center space-y-1">
              <div className="h-2 w-2/3 mx-auto rounded-full" style={{ backgroundColor: theme.inkColor }} />
              <div className="h-1.5 w-1/2 mx-auto rounded-full opacity-45" style={{ backgroundColor: theme.inkColor }} />
            </div>
            <div
              className="flex-1 rounded-xl overflow-hidden border shadow-md relative"
              style={{ borderColor: theme.borderColor }}
            >
              <img
                src={theme.previewImage}
                alt={theme.nameAr}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <span
                className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md text-[8px] font-black shadow"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                معاينة
              </span>
            </div>
          </div>
        )}

        {/* Top badges */}
        <div className="absolute top-2 left-2 z-20 flex items-center gap-1">
          <span
            className={`px-2 py-0.5 rounded-md text-[9px] font-black backdrop-blur-md shadow-xs inline-flex items-center gap-0.5 ${
              isKinetic
                ? 'bg-[#EA580C]/90 text-white'
                : 'bg-black/65 text-white'
            }`}
          >
            {isKinetic ? <Sparkles className="w-2.5 h-2.5" /> : <Layers className="w-2.5 h-2.5" />}
            <span>{isKinetic ? 'متحرك 3D' : 'ثابت هادئ'}</span>
          </span>
        </div>

        {isSelected && (
          <div className="absolute top-2 right-2 z-20 w-6 h-6 rounded-full bg-[#EA580C] text-white flex items-center justify-center shadow-md">
            <Check className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      {/* Info Footer */}
      <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
              {theme.nameAr}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              {theme.swatchColors.map((hex, i) => (
                <span
                  key={i}
                  className="w-3.5 h-3.5 rounded-full border border-black/15"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
            {theme.taglineAr}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D4CCBC]/50 dark:border-[#22355E]/70">
          <span className="text-[9px] font-black text-[#475569] dark:text-[#94A3B8]">
            {CATEGORY_LABELS[theme.category]} · {theme.isDarkTheme ? 'داكن' : 'فاتح'}
          </span>
          {onPreview && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect();
                onPreview();
              }}
              className="px-2 py-0.5 rounded-lg bg-[#EFE9DC] dark:bg-[#132040] hover:bg-[#EA580C] hover:text-white text-[10px] font-black text-[#0C1427] dark:text-[#F7F3EA] transition cursor-pointer"
            >
              معاينة
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
