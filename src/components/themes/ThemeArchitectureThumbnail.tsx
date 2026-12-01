import React from 'react';
import { StorefrontThemeSpec } from '../../lib/storefrontThemes';
import { buildThemeFontFamily } from '../../lib/themeFonts';
import { getThemePreviewShowcase } from '../../data/themePreviewShowcase';

interface ThemeArchitectureThumbnailProps {
  theme: StorefrontThemeSpec;
  storeName?: string;
}

/**
 * معاينة بصرية مصغّرة حقيقية لكل سمة تعكس معماريتها الفعلية وصور حرفية عالية الجودة
 * (بنتو، أقواس، مجلة، جاليري متدرج، أتيليه ليلي، شريط متحفي، مينيمال، ورشة، تحريري، بوتيك).
 */
export const ThemeArchitectureThumbnail: React.FC<ThemeArchitectureThumbnailProps> = ({
  theme,
  storeName,
}) => {
  const showcase = getThemePreviewShowcase(theme);
  const arch = theme.architecture || 'editorial-split';
  const displayFont = buildThemeFontFamily(theme.displayFont);
  const bodyFont = buildThemeFontFamily(theme.bodyFont);
  const brandLabel = storeName || theme.nameAr;

  const isPolaroid = theme.cardLayout === 'polaroid_pop' || theme.cardStyle === 'polaroid';
  const isArch = arch === 'heritage-souq' || theme.cardLayout === 'arch_dome';

  const img0 = showcase.heroImage;
  const img1 = showcase.items[0]?.image || showcase.heroImage;
  const img2 = showcase.items[1]?.image || showcase.heroImage;
  const img3 = showcase.items[2]?.image || showcase.heroImage;

  return (
    <div
      className="relative w-full aspect-[16/11] overflow-hidden select-none flex flex-col justify-between p-2.5"
      style={{
        backgroundColor: theme.pageBg,
        color: theme.inkColor,
        fontFamily: bodyFont,
      }}
    >
      {/* Subtle Top Mini Navbar reflecting theme headerStyle */}
      <div
        className={`flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b shrink-0 ${
          theme.headerStyle === 'centered' ? 'justify-center' : ''
        }`}
        style={{ borderColor: theme.borderColor }}
      >
        <span
          className="text-[10px] font-black truncate max-w-[130px]"
          style={{ fontFamily: displayFont, color: theme.inkColor }}
        >
          {brandLabel}
        </span>
        {theme.headerStyle !== 'centered' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-5 h-1 rounded-full opacity-35" style={{ backgroundColor: theme.inkColor }} />
            <span className="w-4 h-1 rounded-full opacity-35" style={{ backgroundColor: theme.inkColor }} />
            <span
              className="px-1.5 py-0.5 text-[7px] font-black"
              style={{
                backgroundColor: theme.accentBg,
                color: theme.accentInk,
                borderRadius: isArch || isPolaroid ? '999px' : '4px',
              }}
            >
              تسوّق
            </span>
          </div>
        )}
      </div>

      {/* === 1. LOOKBOOK MAGAZINE (Full-bleed Editorial Cover + Overlay Typography) === */}
      {arch === 'lookbook-magazine' && (
        <div className="flex-1 grid grid-cols-12 gap-1.5 min-h-0">
          <div className="col-span-8 relative rounded-md overflow-hidden border" style={{ borderColor: theme.borderColor }}>
            <img
              src={img0}
              alt={theme.nameAr}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent p-2 flex flex-col justify-end">
              <span
                className="text-[10px] font-black text-white leading-tight line-clamp-1"
                style={{ fontFamily: displayFont }}
              >
                {theme.nameAr}
              </span>
              <span className="text-[7px] text-white/80 line-clamp-1">إصدار موسمي مصوّر</span>
            </div>
          </div>
          <div className="col-span-4 flex flex-col gap-1.5 min-h-0">
            <div className="flex-1 rounded-md overflow-hidden border" style={{ borderColor: theme.borderColor }}>
              <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 rounded-md overflow-hidden border" style={{ borderColor: theme.borderColor }}>
              <img src={img2} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      )}

      {/* === 2. BENTO SHOWCASE (Asymmetric Interactive Bento Tiles) === */}
      {arch === 'bento-showcase' && (
        <div className="flex-1 grid grid-cols-12 grid-rows-2 gap-1.5 min-h-0">
          <div
            className="col-span-7 row-span-2 rounded-xl overflow-hidden relative border"
            style={{ borderColor: theme.borderColor }}
          >
            <img src={img0} alt={theme.nameAr} referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/75 to-transparent">
              <span className="text-[9px] font-black text-white block truncate" style={{ fontFamily: displayFont }}>
                {showcase.items[0]?.title}
              </span>
            </div>
          </div>
          <div
            className="col-span-5 row-span-1 rounded-xl p-1.5 flex flex-col justify-center items-center text-center"
            style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
          >
            <span className="text-[10px] font-black leading-none" style={{ fontFamily: displayFont }}>
              +100%
            </span>
            <span className="text-[7px] opacity-90 mt-0.5 truncate max-w-full">صناعة يدوية</span>
          </div>
          <div className="col-span-5 row-span-1 grid grid-cols-2 gap-1.5 min-h-0">
            <div className="rounded-lg overflow-hidden border" style={{ borderColor: theme.borderColor }}>
              <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div className="rounded-lg overflow-hidden border" style={{ borderColor: theme.borderColor }}>
              <img src={img2} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      )}

      {/* === 3. HERITAGE SOUQ / ARCH BOUTIQUE (Arched Dome Frames + Heritage Double Border) === */}
      {arch === 'heritage-souq' && (
        <div
          className="flex-1 flex flex-col justify-between p-1.5 border border-double rounded-xl min-h-0"
          style={{ borderColor: theme.borderColor, backgroundColor: theme.surfaceBg }}
        >
          <div className="text-center pb-1">
            <span
              className="text-[10px] font-black block truncate"
              style={{ fontFamily: displayFont, color: theme.accentText }}
            >
              {theme.nameAr}
            </span>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-1.5 items-end min-h-0">
            {[img1, img0, img2].map((src, i) => (
              <div
                key={i}
                className={`overflow-hidden border ${i === 1 ? 'h-full' : 'h-[86%]'}`}
                style={{
                  borderColor: theme.borderColor,
                  borderRadius: '999px 999px 8px 8px',
                }}
              >
                <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === 4. DARK ATELIER (Dramatic Spotlight + Luminous Framed Pieces) === */}
      {arch === 'dark-atelier' && (
        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
          <div
            className="flex-1 relative rounded-lg overflow-hidden border"
            style={{ borderColor: theme.borderColor }}
          >
            <img src={img0} alt={theme.nameAr} referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover opacity-85" />
            <div className="absolute inset-0 bg-gradient-to-l from-black/80 via-black/45 to-transparent p-2 flex flex-col justify-center">
              <span className="text-[7px] font-bold mb-0.5" style={{ color: theme.accentText }}>
                مجموعة مختارة
              </span>
              <span
                className="text-[10px] font-black text-white leading-tight line-clamp-1 max-w-[72%]"
                style={{ fontFamily: displayFont }}
              >
                {theme.nameAr}
              </span>
              <span
                className="mt-1 inline-block w-fit px-1.5 py-0.5 text-[7px] font-black rounded"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                استكشف
              </span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 h-10 shrink-0">
            {[img1, img2, img3].map((src, i) => (
              <div key={i} className="rounded overflow-hidden border" style={{ borderColor: theme.borderColor }}>
                <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === 5. GALLERY MASONRY (Staggered Artistic Photography Columns) === */}
      {arch === 'gallery-masonry' && (
        <div className="flex-1 grid grid-cols-3 gap-1.5 min-h-0">
          <div className="flex flex-col gap-1.5 min-h-0">
            <div
              className="flex-[1.4] overflow-hidden border"
              style={{
                borderColor: theme.borderColor,
                borderRadius: isPolaroid ? '6px' : '8px',
                boxShadow: isPolaroid ? '2px 2px 0px #18181B' : undefined,
              }}
            >
              <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div
              className="flex-1 rounded-md p-1 flex items-center justify-center text-center"
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
            >
              <span className="text-[8px] font-black leading-tight line-clamp-2" style={{ fontFamily: displayFont }}>
                {theme.shortNameAr}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 min-h-0">
            <div className="flex-1 overflow-hidden border rounded-md" style={{ borderColor: theme.borderColor }}>
              <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div className="flex-[1.3] overflow-hidden border rounded-md" style={{ borderColor: theme.borderColor }}>
              <img src={img2} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5 min-h-0">
            <div className="flex-[1.5] overflow-hidden border rounded-md" style={{ borderColor: theme.borderColor }}>
              <img src={img3} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div
              className="h-6 rounded-md border px-1 flex items-center justify-between"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
            >
              <span className="text-[7px] font-mono font-black" style={{ color: theme.priceColor }}>
                780
              </span>
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.accentBg }} />
            </div>
          </div>
        </div>
      )}

      {/* === 6. MUSEUM STRIP (Numbered Panoramic Curated Exhibits) === */}
      {arch === 'museum-strip' && (
        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
          <div className="flex items-center justify-between text-[7px] font-mono opacity-75">
            <span>01 — {theme.shortNameAr}</span>
            <span style={{ color: theme.accentText }}>02 / 03</span>
          </div>
          <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
            {[
              { num: '01', img: img1, item: showcase.items[0] },
              { num: '02', img: img2, item: showcase.items[1] },
            ].map((card) => (
              <div
                key={card.num}
                className="flex flex-col rounded-lg overflow-hidden border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              >
                <div className="flex-1 overflow-hidden relative">
                  <img src={card.img} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  <span
                    className="absolute top-1 right-1 px-1 py-0.5 text-[7px] font-mono font-bold rounded"
                    style={{ backgroundColor: theme.pageBg, color: theme.inkColor }}
                  >
                    {card.num}
                  </span>
                </div>
                <div className="px-1.5 py-1 flex items-center justify-between gap-1">
                  <span className="text-[7px] font-bold truncate">{card.item?.title}</span>
                  <span className="text-[7px] font-mono font-black shrink-0" style={{ color: theme.priceColor }}>
                    {card.item?.price}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === 7. MINIMAL GRID (Swiss Clean Centered Headline + Pure Grid) === */}
      {arch === 'minimal-grid' && (
        <div className="flex-1 flex flex-col justify-between gap-1.5 min-h-0">
          <div className="text-center py-0.5">
            <span className="text-[11px] font-black block truncate" style={{ fontFamily: displayFont }}>
              {theme.nameAr}
            </span>
            <span className="text-[7px] block truncate" style={{ color: theme.mutedColor }}>
              {theme.craftCategory}
            </span>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-1.5 min-h-0">
            {[img1, img2, img3].map((src, i) => (
              <div
                key={i}
                className="flex flex-col border overflow-hidden"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, borderRadius: '4px' }}
              >
                <div className="flex-1 overflow-hidden">
                  <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                </div>
                <div className="px-1 py-0.5 text-center">
                  <span className="text-[7px] font-mono font-bold" style={{ color: theme.priceColor }}>
                    {showcase.items[i]?.price || 750}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === 8. WORKSHOP CRAFT (Storytelling Workshop Video Card + Craft Strip) === */}
      {arch === 'workshop-craft' && (
        <div className="flex-1 grid grid-cols-12 gap-1.5 min-h-0">
          <div className="col-span-5 flex flex-col justify-between p-1.5 rounded-xl border" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}>
            <div className="space-y-1">
              <span className="text-[7px] font-bold block" style={{ color: theme.accentText }}>
                من داخل الورشة
              </span>
              <span className="text-[9px] font-black leading-snug line-clamp-2" style={{ fontFamily: displayFont }}>
                {theme.nameAr}
              </span>
            </div>
            <span
              className="px-1.5 py-0.5 text-[7px] font-black text-center rounded-lg"
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
            >
              شاهد الصنع
            </span>
          </div>
          <div className="col-span-7 flex flex-col gap-1.5 min-h-0">
            <div className="flex-[1.3] rounded-xl overflow-hidden relative border" style={{ borderColor: theme.borderColor }}>
              <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              <span
                className="absolute inset-0 m-auto w-6 h-6 rounded-full flex items-center justify-center text-[9px] shadow"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                ▶
              </span>
            </div>
            <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
              <div className="rounded-lg overflow-hidden border" style={{ borderColor: theme.borderColor }}>
                <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              </div>
              <div className="rounded-lg overflow-hidden border" style={{ borderColor: theme.borderColor }}>
                <img src={img2} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === 9 & 10. EDITORIAL SPLIT & MODERN BOUTIQUE (Balanced Split Hero + 3 Photo Cards) === */}
      {(arch === 'editorial-split' || arch === 'modern-boutique') && (
        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
          <div
            className="flex-[1.1] grid grid-cols-12 gap-2 items-center p-1.5 rounded-lg border min-h-0"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          >
            <div className="col-span-6 space-y-1 min-w-0">
              <span
                className="text-[9px] font-black leading-tight line-clamp-2 block"
                style={{ fontFamily: displayFont }}
              >
                {theme.nameAr}
              </span>
              <span
                className="inline-block px-1.5 py-0.5 text-[7px] font-black rounded"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                تصفح المعرض
              </span>
            </div>
            <div className="col-span-6 h-full rounded overflow-hidden">
              <img src={img0} alt={theme.nameAr} referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
            </div>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-1.5 min-h-0">
            {[img1, img2, img3].map((src, i) => (
              <div
                key={i}
                className="rounded-md overflow-hidden border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              >
                <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
