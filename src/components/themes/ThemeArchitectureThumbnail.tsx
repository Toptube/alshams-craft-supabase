import React from 'react';
import { StorefrontThemeSpec } from '../../lib/storefrontThemes';
import { buildThemeFontFamily } from '../../lib/themeFonts';
import { getThemePreviewShowcase } from '../../data/themePreviewShowcase';

interface ThemeArchitectureThumbnailProps {
  theme: StorefrontThemeSpec;
  storeName?: string;
  viewportMode?: 'desktop' | 'mobile';
}

/**
 * معاينة بصرية مصغّرة حقيقية لكل سمة (كمبيوتر + موبايل) تعكس معماريتها الفعلية وصور حرفية عالية الجودة
 * (بنتو، أقواس، مجلة، جاليري متدرج، أتيليه ليلي، شريط متحفي، مينيمال، ورشة، تحريري، بوتيك).
 */
export const ThemeArchitectureThumbnail: React.FC<ThemeArchitectureThumbnailProps> = ({
  theme,
  storeName,
  viewportMode = 'desktop',
}) => {
  const showcase = getThemePreviewShowcase(theme);
  const arch = theme.architecture || 'editorial-split';
  const displayFont = buildThemeFontFamily(theme.displayFont);
  const bodyFont = buildThemeFontFamily(theme.bodyFont);
  const brandLabel = storeName || theme.nameAr;

  const isPolaroid = theme.cardLayout === 'polaroid_pop' || theme.cardStyle === 'polaroid';
  const isArch = arch === 'heritage-souq' || theme.cardLayout === 'arch_dome';
  const isHorizontal = arch === 'museum-strip' || theme.cardLayout === 'horizontal_split';

  const img0 = showcase.heroImage;
  const img1 = showcase.items[0]?.image || showcase.heroImage;
  const img2 = showcase.items[1]?.image || showcase.heroImage;
  const img3 = showcase.items[2]?.image || showcase.heroImage;

  if (viewportMode === 'mobile') {
    return (
      <div
        className="relative w-full py-3 px-4 flex items-center justify-center select-none overflow-hidden"
        style={{
          background: theme.isDarkTheme
            ? 'linear-gradient(145deg, #090D16 0%, #161F33 100%)'
            : 'linear-gradient(145deg, #EFE9DC 0%, #E2D9C6 100%)',
        }}
      >
        {/* Crisp Smartphone Frame */}
        <div
          className="w-[144px] aspect-[9/17] rounded-[22px] border-[3px] border-[#0C1427] dark:border-slate-700 shadow-lg overflow-hidden flex flex-col"
          style={{
            backgroundColor: theme.pageBg,
            color: theme.inkColor,
            fontFamily: bodyFont,
          }}
        >
          {/* Phone Top Notch + Mini Header */}
          <div className="pt-1 pb-1 px-2 flex flex-col items-center shrink-0 border-b" style={{ borderColor: theme.borderColor }}>
            <div className="w-8 h-1 rounded-full bg-black/25 dark:bg-white/25 mb-1" />
            <div className="w-full flex items-center justify-between gap-1">
              <span
                className="text-[7px] font-black truncate max-w-[82px]"
                style={{ fontFamily: displayFont, color: theme.inkColor }}
              >
                {brandLabel}
              </span>
              <span
                className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[6px] font-black shrink-0"
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              >
                2
              </span>
            </div>
          </div>

          {/* Mobile Architecture Content */}
          <div className="flex-1 p-1.5 flex flex-col gap-1.5 overflow-hidden">
            {/* 1. LOOKBOOK MAGAZINE — Full-bleed vertical cover with overlay price */}
            {arch === 'lookbook-magazine' && (
              <>
                <div className="relative flex-1 rounded-lg overflow-hidden border" style={{ borderColor: theme.borderColor }}>
                  <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent p-1.5 flex flex-col justify-end">
                    <span className="text-[7px] font-black text-white line-clamp-1" style={{ fontFamily: displayFont }}>
                      {theme.nameAr}
                    </span>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[6px] font-mono font-black text-amber-300">٤٥٠ ج.م</span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[5.5px] font-black"
                        style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                      >
                        اطلب
                      </span>
                    </div>
                  </div>
                </div>
                <div className="h-14 relative rounded-lg overflow-hidden border shrink-0" style={{ borderColor: theme.borderColor }}>
                  <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-black/65 px-1.5 py-0.5 flex items-center justify-between">
                    <span className="text-[5.5px] text-white font-bold truncate">قطعة مميزة</span>
                    <span className="text-[5.5px] text-amber-300 font-mono font-black">٣٢٠ ج.م</span>
                  </div>
                </div>
              </>
            )}

            {/* 2. BENTO SHOWCASE — Full-width featured hero card + 2 asymmetric bento tiles */}
            {arch === 'bento-showcase' && (
              <>
                <div
                  className="h-20 rounded-xl border p-1 flex gap-1.5 shrink-0"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                >
                  <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-16 h-full object-cover rounded-lg shrink-0" />
                  <div className="flex-1 flex flex-col justify-between py-0.5 min-w-0">
                    <span className="text-[6.5px] font-black line-clamp-2 leading-tight" style={{ fontFamily: displayFont }}>
                      الأبرز في المتجر
                    </span>
                    <span
                      className="self-start px-1.5 py-0.5 rounded-md text-[5.5px] font-black"
                      style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                    >
                      تسوّق
                    </span>
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
                  {[img1, img2].map((im, i) => (
                    <div
                      key={i}
                      className="rounded-xl border overflow-hidden flex flex-col"
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    >
                      <img src={im} alt="" referrerPolicy="no-referrer" loading="lazy" className="flex-1 w-full object-cover min-h-0" />
                      <div className="p-1 flex items-center justify-between">
                        <span className="text-[5.5px] font-mono font-black" style={{ color: theme.priceColor }}>
                          {i === 0 ? '٣٨٠' : '٥١٠'}
                        </span>
                        <span className="w-3 h-3 rounded-md flex items-center justify-center text-[6px]" style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}>
                          +
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* 3. HERITAGE SOUQ / ARCH DOME — Centered arch crest + 2-col dome cards */}
            {isArch && arch !== 'lookbook-magazine' && arch !== 'bento-showcase' && (
              <>
                <div
                  className="rounded-t-[40px] rounded-b-lg border p-1.5 text-center shrink-0"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                >
                  <div className="w-10 h-10 mx-auto rounded-full overflow-hidden border mb-1" style={{ borderColor: theme.accentBg }}>
                    <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <div className="text-[6.5px] font-black truncate" style={{ fontFamily: displayFont }}>
                    {theme.nameAr}
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
                  {[img1, img2].map((im, i) => (
                    <div
                      key={i}
                      className="rounded-xl border p-1 flex flex-col items-center justify-between text-center"
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    >
                      <img
                        src={im}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full flex-1 min-h-0 object-cover rounded-t-[999px] rounded-b-md"
                      />
                      <span className="text-[5.5px] font-mono font-black mt-0.5" style={{ color: theme.priceColor }}>
                        {i === 0 ? '٤٢٠ ج.م' : '٢٩٠ ج.م'}
                      </span>
                      <span
                        className="w-full mt-0.5 py-0.5 rounded-full text-[5px] font-black"
                        style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                      >
                        أضف للسلة
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* 4. DARK ATELIER — Spotlight gold-hairline numbered gallery */}
            {arch === 'dark-atelier' && (
              <>
                <div
                  className="h-24 relative rounded-lg overflow-hidden border shrink-0"
                  style={{ borderColor: theme.accentBg }}
                >
                  <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/25 p-1.5 flex flex-col justify-between">
                    <span className="self-end text-[6px] font-mono font-black px-1 rounded" style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}>
                      01
                    </span>
                    <div className="flex items-center justify-between">
                      <span className="text-[6.5px] font-black text-white" style={{ fontFamily: displayFont }}>
                        {theme.nameAr}
                      </span>
                      <span className="text-[6px] font-mono" style={{ color: theme.accentBg }}>٧٨٠</span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
                  {[img1, img2].map((im, i) => (
                    <div
                      key={i}
                      className="rounded-lg border overflow-hidden flex flex-col"
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                    >
                      <img src={im} alt="" referrerPolicy="no-referrer" loading="lazy" className="flex-1 w-full object-cover min-h-0" />
                      <div className="px-1 py-1 flex items-center justify-between border-t" style={{ borderColor: theme.borderColor }}>
                        <span className="text-[5.5px] font-mono font-black" style={{ color: theme.priceColor }}>
                          0{i + 2}
                        </span>
                        <span className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[6px] font-black" style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}>
                          +
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* 5. MUSEUM STRIP / HORIZONTAL SPLIT — Crisp horizontal rows */}
            {isHorizontal && arch !== 'lookbook-magazine' && arch !== 'bento-showcase' && arch !== 'dark-atelier' && !isArch && (
              <div className="flex-1 flex flex-col gap-1.5 min-h-0">
                {[img0, img1, img2].map((im, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-lg border overflow-hidden flex items-stretch min-h-0"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  >
                    <img src={im} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-14 h-full object-cover shrink-0" />
                    <div className="flex-1 p-1 flex flex-col justify-between min-w-0">
                      <span className="text-[6px] font-black truncate" style={{ fontFamily: displayFont }}>
                        قطعة رقم {i + 1}
                      </span>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[5.5px] font-mono font-black" style={{ color: theme.priceColor }}>
                          {350 + i * 90} ج.م
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[5px] font-black"
                          style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                        >
                          شراء
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 6. GALLERY MASONRY — Staggered 2-col tall/short masonry */}
            {arch === 'gallery-masonry' && !isHorizontal && !isArch && (
              <div className="flex-1 grid grid-cols-2 gap-1.5 min-h-0">
                <div className="flex flex-col gap-1.5 min-h-0">
                  <div className="flex-[1.4] rounded-lg overflow-hidden border relative min-h-0" style={{ borderColor: theme.borderColor }}>
                    <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/70 text-white text-[5px] font-mono">٥٤٠</span>
                  </div>
                  <div className="flex-1 rounded-lg overflow-hidden border min-h-0" style={{ borderColor: theme.borderColor }}>
                    <img src={img2} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 min-h-0">
                  <div className="flex-1 rounded-lg overflow-hidden border min-h-0" style={{ borderColor: theme.borderColor }}>
                    <img src={img1} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-[1.4] rounded-lg overflow-hidden border relative min-h-0" style={{ borderColor: theme.borderColor }}>
                    <img src={img3} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded text-[5px] font-black" style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}>
                      تسوّق
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 7. POLAROID POP / MINIMAL LUXURY / ARTISAN / EDITORIAL / BOUTIQUE */}
            {arch !== 'lookbook-magazine' &&
              arch !== 'bento-showcase' &&
              arch !== 'dark-atelier' &&
              arch !== 'gallery-masonry' &&
              !isArch &&
              !isHorizontal && (
                <>
                  <div
                    className={`h-16 relative overflow-hidden shrink-0 ${
                      isPolaroid ? 'rounded-xl border-2 p-1 shadow-[2px_2px_0px_#18181B]' : 'rounded-lg border'
                    }`}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  >
                    <img src={img0} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover rounded-md" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent p-1.5 flex items-end justify-between">
                      <span className="text-[6.5px] font-black text-white truncate" style={{ fontFamily: displayFont }}>
                        {theme.nameAr}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`flex-1 grid ${
                      theme.defaultLayoutCols === 3 ? 'grid-cols-3 gap-1' : 'grid-cols-2 gap-1.5'
                    } min-h-0`}
                  >
                    {(theme.defaultLayoutCols === 3 ? [img1, img2, img3] : [img1, img2]).map((im, i) => (
                      <div
                        key={i}
                        className={`overflow-hidden flex flex-col justify-between ${
                          isPolaroid
                            ? 'rounded-lg border-2 p-0.5 shadow-[2px_2px_0px_#18181B]'
                            : arch === 'minimal-grid'
                            ? 'border-b pb-1'
                            : 'rounded-lg border'
                        }`}
                        style={{
                          backgroundColor: arch === 'minimal-grid' ? 'transparent' : theme.surfaceBg,
                          borderColor: theme.borderColor,
                        }}
                      >
                        <img
                          src={im}
                          alt=""
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full flex-1 min-h-0 object-cover rounded-sm"
                        />
                        <div className="p-1 space-y-0.5">
                          <div className="text-[5.5px] font-mono font-black truncate" style={{ color: theme.priceColor }}>
                            {320 + i * 110} ج.م
                          </div>
                          <div
                            className="w-full py-0.5 text-center text-[5px] font-black"
                            style={
                              arch === 'minimal-grid'
                                ? { border: `1px solid ${theme.inkColor}`, color: theme.inkColor }
                                : {
                                    backgroundColor: theme.accentBg,
                                    color: theme.accentInk,
                                    borderRadius: isPolaroid ? '999px' : '4px',
                                  }
                            }
                          >
                            أضف
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
          </div>
        </div>
      </div>
    );
  }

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
