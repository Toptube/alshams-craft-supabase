import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Megaphone,
  MessageCircle,
  Palette,
  Plus,
  Save,
  Sliders,
  Sparkles,
  Store,
  Trash2,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  StoreThemeOverrides,
  StorefrontThemeId,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { buildThemeFontFamily, ensureThemeFontsLoaded } from '../../lib/themeFonts';
import { StorefrontSectionId } from '../../types/artisanStoreBuilder';
import { ShamsSwitch } from '../ui/ShamsSwitch';
import { ThemeArchitectureThumbnail } from '../themes/ThemeArchitectureThumbnail';
import { ProThemeCustomizerPanel } from '../themes/ProThemeCustomizerPanel';
import {
  DualLandingHeroEditor,
  DualLandingHeroEditorValue,
} from '../common/DualLandingHeroEditor';
import { playTapSound } from '../../lib/sounds';

export interface StudioItemCardData {
  id: string;
  name: string;
  price: number;
  unit?: string;
  category?: string;
  imageUrl?: string;
  isVisible: boolean;
  badge?: string;
}

export interface StoreVisualStudioCanvasProps {
  role: 'artisan' | 'supplier';
  storeName: string;
  storeLogo?: string;
  currencySymbol: string;
  themeId: StorefrontThemeId;
  customOverrides?: StoreThemeOverrides;
  onChangeOverrides: (next: StoreThemeOverrides | undefined) => void;
  sectionOrder: StorefrontSectionId[];
  hiddenSections: StorefrontSectionId[];
  onChangeSectionOrder: (next: StorefrontSectionId[]) => void;
  onToggleSectionVisibility: (sectionId: StorefrontSectionId) => void;
  layoutCols: 1 | 2 | 3;
  onChangeLayoutCols: (cols: 1 | 2 | 3) => void;
  coverUrl?: string;
  onUploadCoverFile?: (file: File) => void | Promise<void>;
  onRemoveCover?: () => void;
  uploadingCover?: boolean;
  headline: string;
  onChangeHeadline: (val: string) => void;
  subtitle: string;
  onChangeSubtitle: (val: string) => void;
  promoBannerText?: string;
  promoBannerEnabled?: boolean;
  items: StudioItemCardData[];
  onReorderItems: (sourceId: string, targetId: string) => void;
  onMoveItemStep: (itemId: string, delta: -1 | 1) => void;
  onEditItem?: (itemId: string) => void;
  onToggleItemVisibility?: (itemId: string) => void;
  onAddNewItem?: () => void;
  galleryImages?: string[];
  contactPhone?: string;
  saving?: boolean;
  onSaveCloud: () => void | Promise<void>;
  onOpenThemeStore: () => void;
  onOpenFullPreview: () => void;
  onJumpToTab?: (tab: string) => void;
  /** Full Hero Studio value embedded directly inside the Storefront Studio */
  heroEditorValue?: DualLandingHeroEditorValue;
  onChangeHeroEditor?: (next: DualLandingHeroEditorValue) => void;
  onAutoCloudSyncHero?: (next: DualLandingHeroEditorValue) => Promise<void> | void;
  heroCtaText?: string;
  onChangeHeroCtaText?: (val: string) => void;
  /** Toggle visibility of the Personal Profile / Identity Card in the public storefront */
  showPersonalProfileInStore?: boolean;
  onTogglePersonalProfileInStore?: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

const SECTION_LABELS: Record<StorefrontSectionId, { title: string; subtitle: string }> = {
  promo_banner: { title: 'شريط العروض والخصومات', subtitle: 'البانر الترويجي والأكواد' },
  hero_header: { title: 'واجهة وغلاف المتجر', subtitle: 'الصورة الرئيسية والترحيب والقصة' },
  products_grid: { title: 'معرض المنتجات والأصناف', subtitle: 'اسحب ورتّب المنتجات أو عدّلها مباشرة' },
  portfolio_gallery: { title: 'معرض الأعمال والصور', subtitle: 'صور إضافية من الورشة والتنفيذ' },
  contact_footer: { title: 'شريط التواصل والختام', subtitle: 'أزرار الواتساب والاتصال وروابطك' },
};

export const StoreVisualStudioCanvas: React.FC<StoreVisualStudioCanvasProps> = ({
  role,
  storeName,
  storeLogo,
  currencySymbol,
  themeId,
  customOverrides,
  onChangeOverrides,
  sectionOrder,
  hiddenSections,
  onChangeSectionOrder,
  onToggleSectionVisibility,
  layoutCols,
  onChangeLayoutCols,
  coverUrl,
  onUploadCoverFile,
  onRemoveCover,
  uploadingCover = false,
  headline,
  onChangeHeadline,
  subtitle,
  onChangeSubtitle,
  promoBannerText,
  promoBannerEnabled = true,
  items,
  onReorderItems,
  onMoveItemStep,
  onEditItem,
  onToggleItemVisibility,
  onAddNewItem,
  galleryImages = [],
  contactPhone,
  saving = false,
  onSaveCloud,
  onOpenThemeStore,
  onOpenFullPreview,
  onJumpToTab,
  heroEditorValue,
  onChangeHeroEditor,
  onAutoCloudSyncHero,
  heroCtaText,
  onChangeHeroCtaText,
  showPersonalProfileInStore = true,
  onTogglePersonalProfileInStore,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [heroStudioExpanded, setHeroStudioExpanded] = useState(true);
  const [draggedSection, setDraggedSection] = useState<StorefrontSectionId | null>(null);
  const [dragOverSection, setDragOverSection] = useState<StorefrontSectionId | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  React.useEffect(() => {
    ensureThemeFontsLoaded();
  }, []);

  const theme = useMemo(
    () => resolveStorefrontTheme(themeId, customOverrides),
    [themeId, customOverrides]
  );
  const displayFont = buildThemeFontFamily(theme.displayFont);
  const bodyFont = buildThemeFontFamily(theme.bodyFont);

  const effectiveSections: StorefrontSectionId[] = useMemo(() => {
    const base: StorefrontSectionId[] =
      role === 'supplier'
        ? ['promo_banner', 'hero_header', 'products_grid', 'contact_footer']
        : ['promo_banner', 'hero_header', 'products_grid', 'portfolio_gallery', 'contact_footer'];
    const valid = sectionOrder.filter((s) => base.includes(s));
    const missing = base.filter((s) => !valid.includes(s));
    return [...valid, ...missing];
  }, [sectionOrder, role]);

  const moveSectionStep = (secId: StorefrontSectionId, delta: -1 | 1) => {
    const list = [...effectiveSections];
    const idx = list.indexOf(secId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return;
    playTapSound();
    const [moved] = list.splice(idx, 1);
    list.splice(nextIdx, 0, moved);
    onChangeSectionOrder(list);
  };

  const dropSection = (src: StorefrontSectionId, target: StorefrontSectionId) => {
    if (!src || !target || src === target) return;
    const list = [...effectiveSections];
    const from = list.indexOf(src);
    const to = list.indexOf(target);
    if (from === -1 || to === -1) return;
    playTapSound();
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    onChangeSectionOrder(list);
  };

  const itemNoun = role === 'supplier' ? 'خامة' : 'منتج';
  const itemsNounPlural = role === 'supplier' ? 'الخامات' : 'المنتجات';

  return (
    <div className="flex-1 overflow-y-auto overscroll-x-none touch-pan-y p-3 sm:p-5 pb-24 space-y-4">
      {/* 1. Active Theme Live Control Banner */}
      <div className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-3 sm:p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-20 sm:w-24 aspect-[16/10] rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] shrink-0 shadow-xs">
              <ThemeArchitectureThumbnail theme={theme} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-[#EA580C] dark:text-amber-400">
                  السمة المفعّلة حالياً
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">·</span>
                <span className="text-[10px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                  {theme.architectureTagAr}
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                {theme.nameAr}
              </h4>
              <div className="flex items-center gap-1.5 mt-1">
                {[theme.pageBg, theme.surfaceBg, theme.accentBg, theme.inkColor].map((c, idx) => (
                  <span
                    key={idx}
                    className="w-3.5 h-3.5 rounded-full border border-black/15"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] font-bold mr-1 truncate">
                  {theme.craftCategory}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenThemeStore();
              }}
              className="h-9 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>تغيير السمة (متجر السمات)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                setCustomizerOpen(true);
              }}
              className="h-9 px-3 rounded-xl bg-[#0C1427] dark:bg-[#132040] hover:bg-[#1E293B] text-[#FBBF24] border border-[#22355E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>الألوان والخطوط</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenFullPreview();
              }}
              className="h-9 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>معاينة</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Drag & Drop Studio Helper Strip */}
      <div className="px-3 py-2 rounded-xl bg-[#EFE9DC]/80 dark:bg-[#132040]/70 border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
        <div className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
          <span>
            رتّب أقسام متجرك أو اسحب {itemsNounPlural} وأفلتها في مكانها، وعدّل النصوص والخلفية مباشرة على الواجهة.
          </span>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={onSaveCloud}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'جاري الحفظ...' : 'حفظ الترتيب والتصميم'}</span>
        </button>
      </div>

      {/* 2.5 Quick Master Eye-Visibility Strip (Personal Profile vs Welcome Hero vs Straight to Products) */}
      {(onTogglePersonalProfileInStore || (heroEditorValue && onChangeHeroEditor)) && (
        <div className="p-3 rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-2 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-[#EA580C]" />
              <span>التحكم السريع بالعين: إظهار أو إخفاء واجهة المتجر والصفحة الشخصية</span>
            </span>

            {onTogglePersonalProfileInStore && heroEditorValue && onChangeHeroEditor && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  if (showPersonalProfileInStore) onTogglePersonalProfileInStore();
                  onChangeHeroEditor({
                    ...heroEditorValue,
                    heroMediaMode: 'hidden',
                    heroImageVisible: false,
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-[#0C1427] hover:bg-[#1E293B] text-[#FBBF24] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Zap className="w-3 h-3" />
                <span>الدخول مباشرة على {itemsNounPlural} والعروض</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onTogglePersonalProfileInStore && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onTogglePersonalProfileInStore();
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 border cursor-pointer transition ${
                  showPersonalProfileInStore
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                }`}
              >
                {showPersonalProfileInStore ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <User className="w-3.5 h-3.5" />
                <span>
                  {showPersonalProfileInStore
                    ? 'بطاقة الصفحة الشخصية والتعريف: ظاهرة'
                    : 'بطاقة الصفحة الشخصية والتعريف: مخفية'}
                </span>
              </button>
            )}

            {heroEditorValue && onChangeHeroEditor && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  const isCurrentlyHidden =
                    heroEditorValue.heroMediaMode === 'hidden' ||
                    (!heroEditorValue.heroImageVisible &&
                      heroEditorValue.heroMediaMode !== 'gallery_slideshow' &&
                      heroEditorValue.heroMediaMode !== 'youtube_video');
                  onChangeHeroEditor({
                    ...heroEditorValue,
                    heroMediaMode: isCurrentlyHidden ? 'images' : 'hidden',
                    heroImageVisible: isCurrentlyHidden,
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 border cursor-pointer transition ${
                  heroEditorValue.heroMediaMode !== 'hidden' &&
                  (heroEditorValue.heroImageVisible ||
                    heroEditorValue.heroMediaMode === 'gallery_slideshow' ||
                    heroEditorValue.heroMediaMode === 'youtube_video')
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                }`}
              >
                {heroEditorValue.heroMediaMode !== 'hidden' &&
                (heroEditorValue.heroImageVisible ||
                  heroEditorValue.heroMediaMode === 'gallery_slideshow' ||
                  heroEditorValue.heroMediaMode === 'youtube_video') ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <ImageIcon className="w-3.5 h-3.5" />
                <span>
                  الواجهة الترحيبية:{' '}
                  {heroEditorValue.heroMediaMode === 'hidden'
                    ? 'مخفية'
                    : heroEditorValue.heroMediaMode === 'gallery_slideshow'
                    ? 'معرض متحرك'
                    : heroEditorValue.heroMediaMode === 'youtube_video'
                    ? 'فيديو يوتيوب'
                    : heroEditorValue.heroImageVisible
                    ? 'صور ترحيبية'
                    : 'مخفية'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Live Themed Interactive Storefront Canvas */}
      <div
        className="rounded-3xl border-2 p-3 sm:p-5 space-y-4 transition-colors shadow-sm"
        style={{
          backgroundColor: theme.pageBg,
          borderColor: theme.borderColor,
          color: theme.inkColor,
          fontFamily: bodyFont,
        }}
      >
        {effectiveSections.map((secId, secIdx) => {
          const isHidden = hiddenSections.includes(secId);
          const meta = SECTION_LABELS[secId];
          const isSecDragging = draggedSection === secId;
          const isSecOver = dragOverSection === secId && draggedSection !== secId;

          return (
            <section
              key={secId}
              draggable
              onDragStart={(e) => {
                // Only treat as section drag if not dragging a product inside
                if (draggedItemId) return;
                setDraggedSection(secId);
                e.dataTransfer.effectAllowed = 'move';
                try {
                  e.dataTransfer.setData('text/section-id', secId);
                } catch {}
              }}
              onDragOver={(e) => {
                if (draggedItemId) return;
                e.preventDefault();
                if (dragOverSection !== secId) setDragOverSection(secId);
              }}
              onDragLeave={() => {
                if (dragOverSection === secId) setDragOverSection(null);
              }}
              onDrop={(e) => {
                if (draggedItemId) return;
                e.preventDefault();
                const src =
                  draggedSection ||
                  (e.dataTransfer.getData('text/section-id') as StorefrontSectionId);
                setDraggedSection(null);
                setDragOverSection(null);
                if (src && src !== secId) dropSection(src, secId);
              }}
              onDragEnd={() => {
                setDraggedSection(null);
                setDragOverSection(null);
              }}
              className={`rounded-2xl border transition-all overflow-hidden ${
                isSecDragging
                  ? 'opacity-50 scale-[0.99] ring-2 ring-[#EA580C]'
                  : isSecOver
                    ? 'ring-2 ring-[#EA580C] border-[#EA580C]'
                    : ''
              } ${isHidden ? 'opacity-55 border-dashed' : ''}`}
              style={{
                backgroundColor: theme.surfaceBg,
                borderColor: isSecOver ? '#EA580C' : theme.borderColor,
              }}
            >
              {/* Slim Section Reorder & Visibility Control Bar */}
              <div
                className="px-3 py-2 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: theme.softBg,
                  borderColor: theme.borderColor,
                }}
              >
                <div
                  data-studio-dnd-handle="true"
                  className="flex items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing select-none"
                >
                  <GripVertical className="w-4 h-4 shrink-0" style={{ color: theme.accentBg }} />
                  <span className="text-[10px] font-mono font-black opacity-70">
                    0{secIdx + 1}
                  </span>
                  <span
                    className="text-xs font-black truncate"
                    style={{ color: theme.inkColor }}
                  >
                    {meta.title}
                  </span>
                  {isHidden && (
                    <span className="text-[10px] font-black text-rose-500 shrink-0">
                      (مخفي)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={secIdx === 0}
                    onClick={() => moveSectionStep(secId, -1)}
                    title="تحريك القسم لأعلى"
                    className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-30 cursor-pointer transition"
                    style={{
                      backgroundColor: theme.surfaceBg,
                      borderColor: theme.borderColor,
                      color: theme.inkColor,
                    }}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={secIdx === effectiveSections.length - 1}
                    onClick={() => moveSectionStep(secId, 1)}
                    title="تحريك القسم لأسفل"
                    className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-30 cursor-pointer transition"
                    style={{
                      backgroundColor: theme.surfaceBg,
                      borderColor: theme.borderColor,
                      color: theme.inkColor,
                    }}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <div
                    title={isHidden ? 'إظهار القسم في المتجر' : 'إخفاء القسم مؤقتاً'}
                    className={`h-7 px-2 rounded-lg inline-flex items-center border transition ${
                      isHidden
                        ? 'bg-rose-500/10 border-rose-500/35'
                        : 'bg-emerald-500/10 border-emerald-500/35'
                    }`}
                  >
                    <ShamsSwitch
                      size="sm"
                      checked={!isHidden}
                      onChange={() => {
                        playTapSound();
                        onToggleSectionVisibility(secId);
                      }}
                      ariaLabel={isHidden ? 'إظهار القسم في المتجر' : 'إخفاء القسم مؤقتاً'}
                      label={isHidden ? 'مخفي' : 'ظاهر'}
                      labelClassName="text-[10px]"
                    />
                  </div>
                </div>
              </div>

              {/* Section Body */}
              {!isHidden && (
                <div className="p-3 sm:p-4">
                  {/* A) PROMO BANNER SECTION */}
                  {secId === 'promo_banner' && (
                    <div
                      className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      style={{
                        backgroundColor: promoBannerEnabled ? theme.accentBg : theme.softBg,
                        color: promoBannerEnabled ? theme.accentInk : theme.mutedColor,
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Megaphone className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-black truncate">
                          {promoBannerText?.trim() || 'أضف شريط عروض أو كود خصم ترحيبي للزوار'}
                        </span>
                      </div>
                      {onJumpToTab && (
                        <button
                          type="button"
                          onClick={() => onJumpToTab('promotions')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-black/20 hover:bg-black/30 text-current cursor-pointer shrink-0"
                        >
                          تعديل العروض والبانر
                        </button>
                      )}
                    </div>
                  )}

                  {/* B) HERO & COVER SECTION (Full Embedded Dual-Hero Studio: Images + Drag Focal + Gallery Slideshow + YouTube Video) */}
                  {secId === 'hero_header' && (
                    <div
                      className="rounded-2xl overflow-hidden border relative"
                      style={{
                        backgroundColor: theme.heroBg,
                        borderColor: theme.heroBorder,
                      }}
                    >
                      <div className="p-3.5 sm:p-5 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {storeLogo ? (
                              <img
                                src={storeLogo}
                                alt={storeName}
                                className="w-11 h-11 rounded-xl object-cover border shrink-0"
                                style={{ borderColor: theme.borderColor }}
                              />
                            ) : (
                              <div
                                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: theme.accentBg,
                                  color: theme.accentInk,
                                }}
                              >
                                <Store className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3
                                className="text-base sm:text-lg font-black truncate"
                                style={{ fontFamily: displayFont, color: theme.inkColor }}
                              >
                                {storeName}
                              </h3>
                              <span
                                className="text-[10px] font-bold"
                                style={{ color: theme.mutedColor }}
                              >
                                تحكم كامل في الصور (كمبيوتر وموبايل)، السحب والإفلات، المعرض المتحرك، أو فيديو يوتيوب
                              </span>
                            </div>
                          </div>

                          {heroEditorValue && onChangeHeroEditor ? (
                            <button
                              type="button"
                              onClick={() => setHeroStudioExpanded((prev) => !prev)}
                              className="h-8 px-3 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
                              style={{
                                backgroundColor: theme.accentBg,
                                color: theme.accentInk,
                              }}
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>
                                {heroStudioExpanded
                                  ? 'طي استوديو الواجهة'
                                  : 'فتح استوديو الصور والفيديو والمعرض'}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  heroStudioExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onUploadCoverFile && (
                                <label
                                  className="h-8 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition"
                                  style={{
                                    backgroundColor: theme.accentBg,
                                    color: theme.accentInk,
                                  }}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>
                                    {uploadingCover
                                      ? 'جاري الرفع...'
                                      : coverUrl
                                        ? 'تغيير الغلاف'
                                        : 'إضافة صورة غلاف'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) onUploadCoverFile(f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                              {coverUrl && onRemoveCover && (
                                <button
                                  type="button"
                                  onClick={onRemoveCover}
                                  title="إزالة الغلاف"
                                  className="h-8 w-8 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label
                              className="block text-[10px] font-bold mb-1"
                              style={{ color: theme.mutedColor }}
                            >
                              العنوان الترحيبي بالواجهة
                            </label>
                            <input
                              type="text"
                              value={headline}
                              onChange={(e) => onChangeHeadline(e.target.value)}
                              placeholder="أهلاً بكم في متجرنا..."
                              className="w-full px-3 py-2 rounded-xl border text-xs font-black outline-none"
                              style={{
                                backgroundColor: theme.surfaceBg,
                                borderColor: theme.borderColor,
                                color: theme.inkColor,
                              }}
                            />
                          </div>
                          <div>
                            <label
                              className="block text-[10px] font-bold mb-1"
                              style={{ color: theme.mutedColor }}
                            >
                              نبذة قصيرة تحت العنوان
                            </label>
                            <input
                              type="text"
                              value={subtitle}
                              onChange={(e) => onChangeSubtitle(e.target.value)}
                              placeholder="صناعة يدوية أصيلة وشحن لجميع المحافظات..."
                              className="w-full px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                              style={{
                                backgroundColor: theme.surfaceBg,
                                borderColor: theme.borderColor,
                                color: theme.inkColor,
                              }}
                            />
                          </div>
                          {onChangeHeroCtaText && (
                            <div>
                              <label
                                className="block text-[10px] font-bold mb-1"
                                style={{ color: theme.mutedColor }}
                              >
                                نص الزر الرئيسي بالواجهة
                              </label>
                              <input
                                type="text"
                                value={heroCtaText || ''}
                                onChange={(e) => onChangeHeroCtaText(e.target.value)}
                                placeholder={
                                  role === 'supplier' ? 'تصفح كتالوج الخامات' : 'تصفح منتجات الورشة'
                                }
                                className="w-full px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                                style={{
                                  backgroundColor: theme.surfaceBg,
                                  borderColor: theme.borderColor,
                                  color: theme.inkColor,
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Full Embedded Dual-Landing Hero Studio directly inside the Store Studio */}
                        {heroEditorValue && onChangeHeroEditor && heroStudioExpanded && (
                          <div className="pt-1 text-[#0C1427] dark:text-[#F7F3EA]">
                            <DualLandingHeroEditor
                              title="استوديو الواجهة الترحيبية (صور / معرض أعمال متحرك / فيديو يوتيوب)"
                              subtitle="ارفع صورة واحدة واضبطها بالسحب والإفلات، أو صورتين (للكمبيوتر والموبايل)، أو اختار عرض معرض أعمالك متحرك، أو رابط فيديو يوتيوب (عرض الشاشة أو شورتس)."
                              storageFolder="covers"
                              filePrefix={role === 'supplier' ? 'supplier_hero' : 'artisan_hero'}
                              value={heroEditorValue}
                              previewTitle={storeName}
                              previewSubtitle={headline || subtitle || undefined}
                              previewPrimaryCta={
                                heroCtaText ||
                                (role === 'supplier' ? 'تصفح كتالوج الخامات' : 'تصفح منتجات الورشة')
                              }
                              accentBg={theme.accentBg}
                              accentInk={theme.accentInk}
                              enableAdvancedMediaModes={true}
                              galleryPreviewImages={
                                galleryImages.length > 0
                                  ? galleryImages
                                  : items.map((i) => i.imageUrl || '').filter(Boolean)
                              }
                              onChange={onChangeHeroEditor}
                              onAutoCloudSync={onAutoCloudSyncHero}
                              onNotifySuccess={onNotifySuccess}
                              onNotifyError={onNotifyError}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* C) PRODUCTS / CATALOG INTERACTIVE DRAG-DROP & REORDER GRID */}
                  {secId === 'products_grid' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-xs font-black"
                            style={{ fontFamily: displayFont, color: theme.inkColor }}
                          >
                            {itemsNounPlural} المعروضة ({items.length})
                          </span>
                          {/* Column layout picker */}
                          <div
                            className="inline-flex items-center p-0.5 rounded-xl border text-[10px] font-black"
                            style={{
                              backgroundColor: theme.softBg,
                              borderColor: theme.borderColor,
                            }}
                          >
                            {([1, 2, 3] as const).map((col) => (
                              <button
                                key={col}
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  onChangeLayoutCols(col);
                                }}
                                className="px-2 py-1 rounded-lg cursor-pointer transition"
                                style={
                                  layoutCols === col
                                    ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                                    : { color: theme.mutedColor }
                                }
                              >
                                {col}×
                              </button>
                            ))}
                          </div>
                        </div>

                        {onAddNewItem && (
                          <button
                            type="button"
                            onClick={onAddNewItem}
                            className="h-8 px-3 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer transition shadow-xs"
                            style={{
                              backgroundColor: theme.accentBg,
                              color: theme.accentInk,
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة {itemNoun}</span>
                          </button>
                        )}
                      </div>

                      {items.length === 0 ? (
                        <div
                          className="py-8 px-4 rounded-2xl border border-dashed text-center space-y-2.5"
                          style={{
                            borderColor: theme.borderColor,
                            backgroundColor: theme.softBg,
                          }}
                        >
                          <Sparkles
                            className="w-7 h-7 mx-auto"
                            style={{ color: theme.accentBg }}
                          />
                          <p className="text-xs font-black" style={{ color: theme.inkColor }}>
                            لم تضف أي {itemNoun} بعد — أضف أول {itemNoun} لترتيبه وتنسيقه هنا مباشرة
                          </p>
                          {onAddNewItem && (
                            <button
                              type="button"
                              onClick={onAddNewItem}
                              className="px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                              style={{
                                backgroundColor: theme.accentBg,
                                color: theme.accentInk,
                              }}
                            >
                              <Plus className="w-4 h-4" />
                              <span>إضافة أول {itemNoun}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`grid gap-2.5 sm:gap-3 ${
                            layoutCols === 1
                              ? 'grid-cols-1'
                              : layoutCols === 3
                                ? 'grid-cols-2 sm:grid-cols-3'
                                : 'grid-cols-2'
                          }`}
                        >
                          {items.map((item, idx) => {
                            const isDragging = draggedItemId === item.id;
                            const isOver = dragOverItemId === item.id && draggedItemId !== item.id;

                            return (
                              <div
                                key={item.id}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDraggedItemId(item.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  try {
                                    e.dataTransfer.setData('text/item-id', item.id);
                                  } catch {}
                                }}
                                onDragOver={(e) => {
                                  if (!draggedItemId) return;
                                  e.stopPropagation();
                                  e.preventDefault();
                                  if (dragOverItemId !== item.id) setDragOverItemId(item.id);
                                }}
                                onDragLeave={(e) => {
                                  e.stopPropagation();
                                  if (dragOverItemId === item.id) setDragOverItemId(null);
                                }}
                                onDrop={(e) => {
                                  if (!draggedItemId) return;
                                  e.stopPropagation();
                                  e.preventDefault();
                                  const srcId =
                                    draggedItemId || e.dataTransfer.getData('text/item-id');
                                  setDraggedItemId(null);
                                  setDragOverItemId(null);
                                  if (srcId && srcId !== item.id) {
                                    playTapSound();
                                    onReorderItems(srcId, item.id);
                                  }
                                }}
                                onDragEnd={(e) => {
                                  e.stopPropagation();
                                  setDraggedItemId(null);
                                  setDragOverItemId(null);
                                }}
                                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                                  isDragging
                                    ? 'opacity-50 scale-[0.97] ring-2 ring-[#EA580C]'
                                    : isOver
                                      ? 'ring-2 ring-[#EA580C]'
                                      : ''
                                } ${!item.isVisible ? 'opacity-60 border-dashed' : ''}`}
                                style={{
                                  backgroundColor: theme.pageBg,
                                  borderColor: isOver ? '#EA580C' : theme.borderColor,
                                }}
                              >
                                {/* Item Drag & Directional Reorder Mini Bar */}
                                <div
                                  className="px-2 py-1.5 border-b flex items-center justify-between gap-1"
                                  style={{
                                    backgroundColor: theme.softBg,
                                    borderColor: theme.borderColor,
                                  }}
                                >
                                  <div
                                    data-studio-dnd-handle="true"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono font-black cursor-grab active:cursor-grabbing select-none"
                                    style={{ color: theme.mutedColor }}
                                  >
                                    <GripVertical
                                      className="w-3.5 h-3.5"
                                      style={{ color: theme.accentBg }}
                                    />
                                    <span>#{idx + 1}</span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {items.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={idx === 0}
                                          onClick={() => {
                                            playTapSound();
                                            onMoveItemStep(item.id, -1);
                                          }}
                                          title="تحريك لليمين / للأمام"
                                          className="w-6 h-6 rounded-md border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                          style={{
                                            backgroundColor: theme.surfaceBg,
                                            borderColor: theme.borderColor,
                                            color: theme.inkColor,
                                          }}
                                        >
                                          <ArrowRight className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={idx === items.length - 1}
                                          onClick={() => {
                                            playTapSound();
                                            onMoveItemStep(item.id, 1);
                                          }}
                                          title="تحريك لليسار / للخلف"
                                          className="w-6 h-6 rounded-md border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                          style={{
                                            backgroundColor: theme.surfaceBg,
                                            borderColor: theme.borderColor,
                                            color: theme.inkColor,
                                          }}
                                        >
                                          <ArrowLeft className="w-3 h-3" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Media */}
                                <div
                                  className="aspect-[4/3] w-full overflow-hidden relative"
                                  style={{ backgroundColor: theme.softBg }}
                                >
                                  {item.imageUrl ? (
                                    <img
                                      src={item.imageUrl}
                                      alt={item.name}
                                      className="w-full h-full object-cover"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center opacity-40">
                                      <ImageIcon className="w-7 h-7" />
                                    </div>
                                  )}
                                </div>

                                {/* Title + Price + Quick Edit / Hide */}
                                <div className="p-2.5 space-y-2">
                                  <div>
                                    <p
                                      className="text-xs font-black truncate"
                                      style={{ fontFamily: displayFont, color: theme.inkColor }}
                                    >
                                      {item.name}
                                    </p>
                                    <p
                                      className="text-[11px] font-mono font-black tabular-nums mt-0.5"
                                      style={{ color: theme.priceColor }}
                                    >
                                      {item.price.toLocaleString('ar-EG')} {currencySymbol}
                                      {item.unit ? ` / ${item.unit}` : ''}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {onEditItem && (
                                      <button
                                        type="button"
                                        onClick={() => onEditItem(item.id)}
                                        className="flex-1 h-7 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                                        style={{
                                          backgroundColor: theme.accentBg,
                                          color: theme.accentInk,
                                        }}
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        <span>تعديل</span>
                                      </button>
                                    )}
                                    {onToggleItemVisibility && (
                                      <button
                                        type="button"
                                        onClick={() => onToggleItemVisibility(item.id)}
                                        title={item.isVisible ? 'إخفاء من المتجر' : 'إظهار في المتجر'}
                                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer shrink-0"
                                        style={{
                                          backgroundColor: theme.surfaceBg,
                                          borderColor: theme.borderColor,
                                          color: item.isVisible ? '#10B981' : '#EF4444',
                                        }}
                                      >
                                        {item.isVisible ? (
                                          <Eye className="w-3.5 h-3.5" />
                                        ) : (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* D) GALLERY SECTION */}
                  {secId === 'portfolio_gallery' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ImageIcon className="w-4 h-4 shrink-0" style={{ color: theme.accentBg }} />
                        <span className="text-xs font-bold" style={{ color: theme.inkColor }}>
                          معرض صور الأعمال ({galleryImages.length} صورة)
                        </span>
                      </div>
                      {onJumpToTab && (
                        <button
                          type="button"
                          onClick={() => onJumpToTab('appearance')}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer"
                          style={{ backgroundColor: theme.softBg, color: theme.inkColor }}
                        >
                          إدارة صور المعرض
                        </button>
                      )}
                    </div>
                  )}

                  {/* E) CONTACT FOOTER SECTION */}
                  {secId === 'contact_footer' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageCircle
                          className="w-4 h-4 shrink-0"
                          style={{ color: theme.accentBg }}
                        />
                        <span className="text-xs font-bold truncate" style={{ color: theme.inkColor }}>
                          التواصل والطلبات المباشرة
                          {contactPhone ? ` · ${contactPhone}` : ''}
                        </span>
                      </div>
                      {onJumpToTab && (
                        <button
                          type="button"
                          onClick={() => onJumpToTab('appearance')}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer"
                          style={{ backgroundColor: theme.softBg, color: theme.inkColor }}
                        >
                          تعديل بيانات التواصل
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Slide-Over Pro Studio Customizer Drawer (Pickr Colors, Google Fonts, Light/Dark, Geometry) */}
      {customizerOpen && (
        <div className="fixed inset-0 z-[110] flex justify-end bg-black/50 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setCustomizerOpen(false)}
          />
          <aside className="w-full max-w-md h-full bg-[#FFFDF8] dark:bg-[#0B1326] border-r border-[#D4CCBC] dark:border-[#1E2E52] flex flex-col shadow-2xl overscroll-x-none touch-pan-y">
            <div className="h-[54px] px-4 border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#EA580C]" />
                <h4 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  تخصيص الألوان والخطوط والهيكل
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <ProThemeCustomizerPanel
                themeId={themeId}
                overrides={customOverrides}
                onChange={(next) => onChangeOverrides(next)}
              />
            </div>

            <div className="p-3 border-t border-[#D4CCBC] dark:border-[#1E2E52] flex items-center gap-2 shrink-0 bg-[#F7F3EA] dark:bg-[#0D162E]">
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await onSaveCloud();
                  setCustomizerOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ وتطبيق التخصيص'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
