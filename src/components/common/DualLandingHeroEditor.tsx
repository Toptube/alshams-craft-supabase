import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eye,
  EyeOff,
  Hand,
  Image as ImageIcon,
  Images,
  Loader2,
  Maximize2,
  Monitor,
  Move,
  Play,
  Plus,
  RotateCcw,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Youtube,
} from 'lucide-react';
import {
  HeroButtonAction,
  HeroButtonVariant,
  HeroCustomButton,
  HeroHorizontalAlign,
  HeroImageFitMode,
  HeroMediaMode,
  HeroVerticalAlign,
  HeroYoutubeOrientation,
  clampFocalPercent,
  clampHeroOffset,
  clampHeroOpacity,
  parseYouTubeHeroUrl,
} from '../../types/heroLanding';
import {
  AlshamsMediaFolder,
  compressUploadAndReplaceMedia,
  deleteReplacedMediaIfStored,
} from '../../services/mediaStorageService';

export interface DualLandingHeroEditorValue {
  heroEnabled?: boolean;
  heroMediaMode?: HeroMediaMode;
  heroImageVisible: boolean;
  heroShowTextAndButtons?: boolean;
  heroDesktopBg: string;
  heroMobileBg: string;
  heroDesktopFocalX?: number;
  heroDesktopFocalY?: number;
  heroMobileFocalX?: number;
  heroMobileFocalY?: number;
  heroDesktopFit?: HeroImageFitMode;
  heroMobileFit?: HeroImageFitMode;
  heroYoutubeUrl?: string;
  heroYoutubeOrientation?: HeroYoutubeOrientation;
  heroImageOpacity: number; // 0..1
  heroVerticalAlign: HeroVerticalAlign;
  heroHorizontalAlign: HeroHorizontalAlign;
  heroTextOffsetY: number;
  heroTextOffsetX: number;
  heroExtraButtons: HeroCustomButton[];
}

interface DualLandingHeroEditorProps {
  title?: string;
  subtitle?: string;
  value: DualLandingHeroEditorValue;
  previewEyebrow?: string;
  previewTitle: string;
  previewSubtitle?: string;
  previewPrimaryCta?: string;
  accentBg?: string;
  accentInk?: string;
  defaultDesktopBg?: string;
  defaultMobileBg?: string;
  storageFolder?: AlshamsMediaFolder;
  filePrefix: string;
  showHeroEnabledToggle?: boolean;
  /** Enable switching between Images, Gallery Slideshow, YouTube Video, and Hidden */
  enableAdvancedMediaModes?: boolean;
  /** Sample images from the store's portfolio/catalog for the Gallery Slideshow preview */
  galleryPreviewImages?: string[];
  /** Called immediately on any local field edit */
  onChange: (next: DualLandingHeroEditorValue) => void;
  /** Optional immediate cloud sync callback called automatically after upload/removal */
  onAutoCloudSync?: (next: DualLandingHeroEditorValue) => Promise<void> | void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

export const DualLandingHeroEditor: React.FC<DualLandingHeroEditorProps> = ({
  title = 'صور الواجهة الترحيبية (للكمبيوتر وللموبايل) والتحكم الكامل',
  subtitle = 'ارفع صورة واحدة واضبطها بالسحب والإفلات، أو صورتين، أو اعرض معرض أعمالك متحرك، أو فيديو يوتيوب — كل صورة تُضغط تلقائياً لكيلوبايت خفيفة وتُحذف القديمة تلقائياً.',
  value,
  previewEyebrow,
  previewTitle,
  previewSubtitle,
  previewPrimaryCta = 'تصفح المعروضات',
  accentBg = '#EA580C',
  accentInk = '#FFFFFF',
  defaultDesktopBg = '',
  defaultMobileBg = '',
  storageFolder = 'covers',
  filePrefix,
  showHeroEnabledToggle = false,
  enableAdvancedMediaModes = true,
  galleryPreviewImages = [],
  onChange,
  onAutoCloudSync,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('mobile');
  const [uploadingTarget, setUploadingTarget] = useState<'desktop' | 'mobile' | null>(null);
  const [lastCompressionNote, setLastCompressionNote] = useState<string>('');
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [isDraggingFocal, setIsDraggingFocal] = useState(false);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    initFx: number;
    initFy: number;
    width: number;
    height: number;
  } | null>(null);

  // Quick add extra button state
  const [newBtnLabel, setNewBtnLabel] = useState('');
  const [newBtnAction, setNewBtnAction] = useState<HeroButtonAction>('whatsapp');
  const [newBtnUrl, setNewBtnUrl] = useState('');
  const [newBtnVariant, setNewBtnVariant] = useState<HeroButtonVariant>('glass');

  const activeMediaMode: HeroMediaMode = value.heroMediaMode || 'images';
  const showTextAndButtons = value.heroShowTextAndButtons !== false;
  const safeOpacity = clampHeroOpacity(value.heroImageOpacity, 0.88);
  const opacityPct = Math.round(safeOpacity * 100);
  const safeOffsetY = clampHeroOffset(value.heroTextOffsetY);
  const safeOffsetX = clampHeroOffset(value.heroTextOffsetX);
  const dFocalX = clampFocalPercent(value.heroDesktopFocalX);
  const dFocalY = clampFocalPercent(value.heroDesktopFocalY);
  const mFocalX = clampFocalPercent(value.heroMobileFocalX);
  const mFocalY = clampFocalPercent(value.heroMobileFocalY);
  const dFit: HeroImageFitMode = value.heroDesktopFit || 'cover';
  const mFit: HeroImageFitMode = value.heroMobileFit || 'cover';

  const cleanGalleryImages = galleryPreviewImages.filter((u) => Boolean(String(u || '').trim()));

  useEffect(() => {
    if (activeMediaMode !== 'gallery_slideshow' || cleanGalleryImages.length <= 1) return;
    const t = window.setInterval(() => {
      setPreviewSlideIdx((prev) => (prev + 1) % cleanGalleryImages.length);
    }, 2800);
    return () => window.clearInterval(t);
  }, [activeMediaMode, cleanGalleryImages.length]);

  const patch = (partial: Partial<DualLandingHeroEditorValue>) => {
    const next: DualLandingHeroEditorValue = { ...value, ...partial };
    onChange(next);
    return next;
  };

  const handleUpload = async (
    target: 'desktop' | 'mobile',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingTarget(target);
    try {
      const previousUrl = target === 'desktop' ? value.heroDesktopBg : value.heroMobileBg;
      const { url, sizeKb, deletedOld } = await compressUploadAndReplaceMedia(file, {
        previousUrl,
        folder: storageFolder,
        filePrefix: `${filePrefix}_${target}`,
        maxWidth: target === 'desktop' ? 1600 : 1080,
        maxHeight: target === 'desktop' ? 1080 : 1920,
        targetMaxKb: 95,
      });

      const next = patch({
        heroMediaMode: 'images',
        heroImageVisible: true,
        [target === 'desktop' ? 'heroDesktopBg' : 'heroMobileBg']: url,
      });
      setPreviewDevice(target);

      const note =
        target === 'desktop'
          ? `تم ضغط ورفع صورة الكمبيوتر (${sizeKb} ك.ب)${deletedOld ? ' وحذف الصورة القديمة تلقائياً' : ''}`
          : `تم ضغط ورفع صورة الموبايل (${sizeKb} ك.ب)${deletedOld ? ' وحذف الصورة القديمة تلقائياً' : ''}`;
      setLastCompressionNote(note);

      if (onAutoCloudSync) {
        await onAutoCloudSync(next);
        onNotifySuccess?.(`${note} — وتم الحفظ سحابياً فوراً!`);
      } else {
        onNotifySuccess?.(`${note} — اضغط «حفظ» للنشر.`);
      }
    } catch (err: any) {
      onNotifyError?.(err?.message || 'تعذر ضغط أو رفع الصورة');
    } finally {
      setUploadingTarget(null);
      e.target.value = '';
    }
  };

  const handleRemoveOrReset = async (target: 'desktop' | 'mobile', mode: 'clear' | 'default') => {
    const previousUrl = target === 'desktop' ? value.heroDesktopBg : value.heroMobileBg;
    const replacement =
      mode === 'default' ? (target === 'desktop' ? defaultDesktopBg : defaultMobileBg) : '';

    if (previousUrl && previousUrl !== replacement) {
      await deleteReplacedMediaIfStored(previousUrl);
    }

    const next = patch({
      [target === 'desktop' ? 'heroDesktopBg' : 'heroMobileBg']: replacement,
    });

    if (onAutoCloudSync) {
      await onAutoCloudSync(next);
      onNotifySuccess?.(
        mode === 'clear'
          ? 'تم حذف الصورة القديمة وتحديث المتجر سحابياً فوراً.'
          : 'تمت الاستعادة للصورة الافتراضية وحذف القديمة سحابياً.'
      );
    }
  };

  const handleAddButton = () => {
    const label = newBtnLabel.trim();
    if (!label) {
      onNotifyError?.('اكتب اسم الزر أولاً');
      return;
    }
    const existing = value.heroExtraButtons || [];
    if (existing.length >= 3) {
      onNotifyError?.('الحد الأقصى 3 أزرار إضافية على الواجهة الترحيبية');
      return;
    }
    const created: HeroCustomButton = {
      id: `hbtn_${Date.now()}`,
      label,
      action: newBtnAction,
      url: newBtnAction === 'scroll_catalog' ? undefined : newBtnUrl.trim() || undefined,
      variant: newBtnVariant,
    };
    patch({ heroExtraButtons: [...existing, created], heroShowTextAndButtons: true });
    setNewBtnLabel('');
    setNewBtnUrl('');
  };

  const handleRemoveButton = (id: string) => {
    patch({
      heroExtraButtons: (value.heroExtraButtons || []).filter((b) => b.id !== id),
    });
  };

  // Interactive Pointer Drag-to-Position handler for live preview frame (Mouse + Touch)
  const activeFocalX = previewDevice === 'mobile' ? mFocalX : dFocalX;
  const activeFocalY = previewDevice === 'mobile' ? mFocalY : dFocalY;
  const activeFit = previewDevice === 'mobile' ? mFit : dFit;

  const handleFocalPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeMediaMode !== 'images' || activeFit === 'fill') return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDraggingFocal(true);
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initFx: activeFocalX,
      initFy: activeFocalY,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    };
  };

  const handleFocalPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingFocal || !dragOriginRef.current) return;
    const { startX, startY, initFx, initFy, width, height } = dragOriginRef.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    // Dragging photo right shifts viewport left (intuitive grab-and-pan feel)
    const nextFx = clampFocalPercent(initFx - (dx / width) * 100);
    const nextFy = clampFocalPercent(initFy - (dy / height) * 100);
    if (previewDevice === 'mobile') {
      patch({ heroMobileFocalX: nextFx, heroMobileFocalY: nextFy });
    } else {
      patch({ heroDesktopFocalX: nextFx, heroDesktopFocalY: nextFy });
    }
  };

  const handleFocalPointerUp = () => {
    setIsDraggingFocal(false);
    dragOriginRef.current = null;
  };

  // Single photo automatically previews on BOTH desktop & mobile
  const previewBgSrc =
    activeMediaMode === 'gallery_slideshow'
      ? cleanGalleryImages[previewSlideIdx % Math.max(cleanGalleryImages.length, 1)] || ''
      : previewDevice === 'mobile'
      ? value.heroMobileBg || value.heroDesktopBg || defaultMobileBg || defaultDesktopBg
      : value.heroDesktopBg || value.heroMobileBg || defaultDesktopBg || defaultMobileBg;

  const parsedYt = parseYouTubeHeroUrl(value.heroYoutubeUrl);
  const effectiveYtOrientation: HeroYoutubeOrientation =
    value.heroYoutubeOrientation || (parsedYt?.isShorts ? 'shorts' : 'landscape');

  const previewVerticalCls =
    value.heroVerticalAlign === 'top'
      ? 'justify-start'
      : value.heroVerticalAlign === 'bottom'
      ? 'justify-end'
      : 'justify-center';

  const previewHorizontalCls =
    value.heroHorizontalAlign === 'center'
      ? 'items-center text-center mx-auto'
      : value.heroHorizontalAlign === 'left'
      ? 'items-end text-left mr-auto'
      : 'items-start text-right ml-auto';

  return (
    <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-4">
      {/* Header + Quick Eye Toggles */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-black text-xs sm:text-sm text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
            <ImageIcon className="w-4 h-4 text-[#EA580C]" />
            <span>{title}</span>
          </h4>
          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {showHeroEnabledToggle && (
            <button
              type="button"
              onClick={() => patch({ heroEnabled: value.heroEnabled === false ? true : false })}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer transition ${
                value.heroEnabled !== false
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8] border-[#D4CCBC] dark:border-[#22355E]'
              }`}
            >
              {value.heroEnabled !== false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{value.heroEnabled !== false ? 'القسم ظاهر' : 'القسم مخفي'}</span>
            </button>
          )}

          {activeMediaMode !== 'hidden' && (
            <button
              type="button"
              onClick={() => patch({ heroShowTextAndButtons: !showTextAndButtons })}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer transition ${
                showTextAndButtons
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
              }`}
            >
              {showTextAndButtons ? <Type className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{showTextAndButtons ? 'النصوص والزراير ظاهرة' : 'النصوص والزراير مخفية'}</span>
            </button>
          )}

          {activeMediaMode === 'images' && (
            <button
              type="button"
              onClick={() => patch({ heroImageVisible: !value.heroImageVisible })}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer transition ${
                value.heroImageVisible
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8] border-[#D4CCBC] dark:border-[#22355E]'
              }`}
            >
              {value.heroImageVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{value.heroImageVisible ? 'الصور ظاهرة' : 'الصور مخفية'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 1-Tap Hero Media Mode Selector */}
      {enableAdvancedMediaModes && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              {
                id: 'images' as const,
                label: 'صور ترحيبية',
                hint: 'صورة أو صورتين + سحب',
                icon: <ImageIcon className="w-4 h-4" />,
              },
              {
                id: 'gallery_slideshow' as const,
                label: 'معرض أعمال متحرك',
                hint: 'صور تلف تلقائياً',
                icon: <Images className="w-4 h-4" />,
              },
              {
                id: 'youtube_video' as const,
                label: 'فيديو يوتيوب',
                hint: 'عرض الشاشة أو ستوري',
                icon: <Youtube className="w-4 h-4" />,
              },
              {
                id: 'hidden' as const,
                label: 'إخفاء الواجهة',
                hint: 'دخول مباشر للمتجر',
                icon: <EyeOff className="w-4 h-4" />,
              },
            ]
          ).map((opt) => {
            const active = activeMediaMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  patch({
                    heroMediaMode: opt.id,
                    heroImageVisible: opt.id !== 'hidden',
                  })
                }
                className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex flex-col gap-1 ${
                  active
                    ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C] shadow-sm'
                    : 'bg-[#EFE9DC] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]/60'
                }`}
              >
                <div className="flex items-center gap-1.5 font-black text-xs">
                  {opt.icon}
                  <span>{opt.label}</span>
                </div>
                <span
                  className={`text-[10px] font-bold ${
                    active ? 'opacity-90' : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 1-Tap Smart Hero Presets Strip */}
      {enableAdvancedMediaModes && (
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#EFE9DC]/70 dark:bg-[#132040]/70 border border-[#D4CCBC] dark:border-[#22355E]">
          <span className="text-[10px] font-black text-[#C2410C] dark:text-[#FBBF24] inline-flex items-center gap-1 ml-1">
            <Sparkles className="w-3 h-3" />
            <span>قوالب سريعة:</span>
          </span>
          <button
            type="button"
            onClick={() =>
              patch({
                heroEnabled: true,
                heroMediaMode: 'images',
                heroImageVisible: true,
                heroShowTextAndButtons: true,
                heroImageOpacity: 0.9,
                heroVerticalAlign: 'center',
                heroHorizontalAlign: 'right',
                heroTextOffsetX: 0,
                heroTextOffsetY: 0,
              })
            }
            className="px-2.5 py-1 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[10px] font-black cursor-pointer transition"
          >
            صفحة هبوط سينمائية
          </button>
          <button
            type="button"
            onClick={() =>
              patch({
                heroEnabled: true,
                heroMediaMode: 'images',
                heroImageVisible: true,
                heroShowTextAndButtons: false,
                heroImageOpacity: 1,
              })
            }
            className="px-2.5 py-1 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[10px] font-black cursor-pointer transition"
          >
            صورة صافية بدون كتابة
          </button>
          <button
            type="button"
            onClick={() =>
              patch({
                heroEnabled: true,
                heroMediaMode: 'gallery_slideshow',
                heroImageVisible: true,
                heroShowTextAndButtons: true,
                heroImageOpacity: 0.85,
                heroVerticalAlign: 'bottom',
                heroHorizontalAlign: 'right',
              })
            }
            className="px-2.5 py-1 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[10px] font-black cursor-pointer transition"
          >
            معرض أعمال متحرك
          </button>
          <button
            type="button"
            onClick={() =>
              patch({
                heroEnabled: true,
                heroMediaMode: 'youtube_video',
                heroImageVisible: true,
                heroShowTextAndButtons: false,
              })
            }
            className="px-2.5 py-1 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[10px] font-black cursor-pointer transition"
          >
            فيديو يوتيوب صافي
          </button>
        </div>
      )}

      {lastCompressionNote && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 text-[11px] font-black">
          ✓ {lastCompressionNote}
        </div>
      )}

      {/* HIDDEN MODE MESSAGE */}
      {activeMediaMode === 'hidden' && (
        <div className="p-4 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-dashed border-[#D4CCBC] dark:border-[#22355E] text-center space-y-1">
          <p className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
            الواجهة الترحيبية مخفية حالياً
          </p>
          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            العميل هيدخل مباشرة على بطاقة التعريف أو على المنتجات والعروض على طول حسب اختيارك.
          </p>
        </div>
      )}

      {/* MODE 1: SINGLE OR DUAL IMAGE UPLOADERS */}
      {activeMediaMode === 'images' && (
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold text-[#C2410C] dark:text-amber-300 px-1">
            💡 تقدر ترفع <strong>صورة واحدة بس</strong> وهتشتغل على الموبايل والكمبيوتر مع بعض (وتضبط مكانها بالسحب والإفلات تحت)، أو ترفع <strong>صورتين منفصلتين</strong> (واحدة بالعرض للكمبيوتر وواحدة بالطول للموبايل).
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Desktop Photo */}
            <div className="p-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
                  <span>صورة شاشة الكمبيوتر (بالعرض · 16:9)</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {defaultDesktopBg && value.heroDesktopBg !== defaultDesktopBg && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOrReset('desktop', 'default')}
                      className="text-[10px] font-black text-[#C2410C] dark:text-[#FBBF24] hover:underline cursor-pointer"
                    >
                      افتراضي
                    </button>
                  )}
                  {value.heroDesktopBg && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOrReset('desktop', 'clear')}
                      title="حذف الصورة"
                      className="text-[10px] font-black text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full aspect-video rounded-xl overflow-hidden bg-[#0C1427] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center">
                {value.heroDesktopBg ? (
                  <img
                    src={value.heroDesktopBg}
                    alt="صورة شاشة الكمبيوتر بالعرض"
                    style={{ objectPosition: `${dFocalX}% ${dFocalY}%` }}
                    className={`w-full h-full ${dFit === 'fill' ? 'object-fill' : 'object-cover'}`}
                  />
                ) : (
                  <span className="text-[11px] font-bold text-slate-400 px-3 text-center">
                    {value.heroMobileBg
                      ? 'تستخدم نفس صورة الموبايل تلقائياً'
                      : 'لم يتم رفع صورة لشاشة الكمبيوتر بعد'}
                  </span>
                )}
              </div>

              <label className="w-full py-2 px-3 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] text-[#FBBF24] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition">
                {uploadingTarget === 'desktop' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingTarget === 'desktop'
                    ? 'جاري الضغط والرفع...'
                    : 'رفع صورة شاشة الكمبيوتر (بالعرض)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingTarget !== null}
                  onChange={(e) => handleUpload('desktop', e)}
                />
              </label>
            </div>

            {/* Mobile Photo */}
            <div className="p-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
                  <span>صورة شاشة الموبايل (بالطول · 9:16)</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {defaultMobileBg && value.heroMobileBg !== defaultMobileBg && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOrReset('mobile', 'default')}
                      className="text-[10px] font-black text-[#C2410C] dark:text-[#FBBF24] hover:underline cursor-pointer"
                    >
                      افتراضي
                    </button>
                  )}
                  {value.heroMobileBg && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOrReset('mobile', 'clear')}
                      title="حذف الصورة"
                      className="text-[10px] font-black text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div className="w-[116px] aspect-[9/16] mx-auto rounded-2xl overflow-hidden bg-[#0C1427] border-2 border-[#0C1427] dark:border-[#FBBF24]/40 shadow-md flex items-center justify-center">
                {value.heroMobileBg ? (
                  <img
                    src={value.heroMobileBg}
                    alt="صورة شاشة الموبايل بالطول"
                    style={{ objectPosition: `${mFocalX}% ${mFocalY}%` }}
                    className={`w-full h-full ${mFit === 'fill' ? 'object-fill' : 'object-cover'}`}
                  />
                ) : (
                  <span className="text-[10px] font-bold text-slate-400 px-2 text-center">
                    {value.heroDesktopBg ? 'تستخدم صورة الكمبيوتر تلقائياً' : 'بدون صورة موبايل'}
                  </span>
                )}
              </div>

              <label className="w-full py-2 px-3 rounded-xl bg-[#0C1427] hover:bg-[#1E293B] text-[#FBBF24] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition">
                {uploadingTarget === 'mobile' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingTarget === 'mobile'
                    ? 'جاري الضغط والرفع...'
                    : 'رفع صورة شاشة الموبايل (بالطول)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingTarget !== null}
                  onChange={(e) => handleUpload('mobile', e)}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: GALLERY SLIDESHOW INFO */}
      {activeMediaMode === 'gallery_slideshow' && (
        <div className="p-3.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
              <Images className="w-4 h-4 text-[#EA580C]" />
              <span>معرض الأعمال والصور المتحرك في مقدمة المتجر</span>
            </span>
            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">
              {cleanGalleryImages.length} صورة جاهزة للعرض
            </span>
          </div>
          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            تلف صور معرض أعمالك ومنتجاتك المميزة تلقائياً بشكل سينمائي ناعم في أول المتجر والكتابة فوقيها (أو بدون كتابة لو قفلت النصوص والزراير).
          </p>
          {cleanGalleryImages.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {cleanGalleryImages.slice(0, 8).map((img, i) => (
                <img
                  key={i}
                  src={img}
                  alt=""
                  className="w-14 h-14 rounded-lg object-cover border border-[#D4CCBC] dark:border-[#22355E] shrink-0"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODE 3: YOUTUBE VIDEO INPUT & ORIENTATION */}
      {activeMediaMode === 'youtube_video' && (
        <div className="p-3.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
              <Youtube className="w-4 h-4 text-rose-600" />
              <span>رابط فيديو اليوتيوب (فيديو عادي أو YouTube Shorts)</span>
            </label>
            <input
              type="url"
              dir="ltr"
              value={value.heroYoutubeUrl || ''}
              onChange={(e) => {
                const raw = e.target.value;
                const parsed = parseYouTubeHeroUrl(raw);
                patch({
                  heroYoutubeUrl: raw,
                  heroYoutubeOrientation: parsed?.isShorts
                    ? 'shorts'
                    : value.heroYoutubeOrientation || 'landscape',
                });
              }}
              placeholder="https://www.youtube.com/watch?v=... أو https://youtube.com/shorts/..."
              className="w-full h-10 px-3 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-mono"
            />
            {value.heroYoutubeUrl && !parsedYt && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                تأكد من لصق رابط يوتيوب صحيح (مثل youtube.com/watch?v= أو youtube.com/shorts/ أو youtu.be/).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] block">
              شكل عرض الفيديو على الصفحة:
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => patch({ heroYoutubeOrientation: 'landscape' })}
                className={`py-2 px-3 rounded-xl border text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  effectiveYtOrientation === 'landscape'
                    ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                    : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>فيديو بعرض الشاشة (16:9)</span>
              </button>
              <button
                type="button"
                onClick={() => patch({ heroYoutubeOrientation: 'shorts' })}
                className={`py-2 px-3 rounded-xl border text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  effectiveYtOrientation === 'shorts'
                    ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                    : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>فيديو ستوري / شورتس بالطول (9:16)</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            💡 لو عايز الفيديو يظهر صافي بدون أي كتابة ولا زراير فوقه، اضغط زر <strong>«النصوص والزراير ظاهرة»</strong> فوق علشان تخفيها تماماً.
          </p>
        </div>
      )}

      {/* Opacity + Text Position + Extra Buttons (only when mode !== hidden) */}
      {activeMediaMode !== 'hidden' && (
        <>
          <div className="p-3.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
            {/* Continuous Opacity Control */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  درجة وضوح وشفافية الخلفية
                </label>
                <span className="font-mono tabular-nums font-black text-[#C2410C] dark:text-[#FBBF24]">
                  {opacityPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={opacityPct}
                onChange={(e) => patch({ heroImageOpacity: Number(e.target.value) / 100 })}
                className="w-full accent-[#EA580C] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
                <span>شفافة تماماً (0%)</span>
                <span>هادئة (50%)</span>
                <span>واضحة جداً (90%)</span>
                <span>كاملة (100%)</span>
              </div>
            </div>

            {/* Text & Buttons Position Controls (only when text & buttons are shown) */}
            {showTextAndButtons && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4CCBC]/70 dark:border-[#22355E]">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                      مكان الكتابة والأزرار (أعلى / وسط / أسفل)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'top', label: 'أعلى' },
                          { id: 'center', label: 'منتصف' },
                          { id: 'bottom', label: 'أسفل' },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => patch({ heroVerticalAlign: pos.id })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                            value.heroVerticalAlign === pos.id
                              ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                              : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#334155] dark:text-[#CBD5E1]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                      اتجاه الكتابة والأزرار (يمين / وسط / شمال)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'right', label: 'يمين', icon: <AlignRight className="w-3.5 h-3.5" /> },
                          { id: 'center', label: 'وسط', icon: <AlignCenter className="w-3.5 h-3.5" /> },
                          { id: 'left', label: 'شمال', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                        ] as const
                      ).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => patch({ heroHorizontalAlign: al.id })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-black border inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                            value.heroHorizontalAlign === al.id
                              ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                              : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#334155] dark:text-[#CBD5E1]'
                          }`}
                        >
                          {al.icon}
                          <span>{al.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Fine X / Y Position Nudge */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4CCBC]/70 dark:border-[#22355E]">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#475569] dark:text-[#94A3B8] flex items-center gap-1">
                        <Move className="w-3 h-3 text-[#EA580C]" />
                        <span>تحريك دقيق لأعلى / لأسفل</span>
                      </span>
                      <span className="font-mono tabular-nums font-black">{safeOffsetY}px</span>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      step={4}
                      value={safeOffsetY}
                      onChange={(e) => patch({ heroTextOffsetY: Number(e.target.value) })}
                      className="w-full accent-[#EA580C] cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#475569] dark:text-[#94A3B8] flex items-center gap-1">
                        <Move className="w-3 h-3 text-[#EA580C]" />
                        <span>تحريك دقيق يمين / شمال</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono tabular-nums font-black">{safeOffsetX}px</span>
                        {(safeOffsetX !== 0 || safeOffsetY !== 0) && (
                          <button
                            type="button"
                            onClick={() => patch({ heroTextOffsetX: 0, heroTextOffsetY: 0 })}
                            className="text-[10px] font-black text-[#C2410C] dark:text-[#FBBF24] inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>تصفير</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      step={4}
                      value={safeOffsetX}
                      onChange={(e) => patch({ heroTextOffsetX: Number(e.target.value) })}
                      className="w-full accent-[#EA580C] cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Extra Custom CTA Buttons Manager */}
          {showTextAndButtons && (
            <div className="p-3.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  أزرار إضافية على الواجهة الترحيبية (اختياري — حتى 3 أزرار)
                </span>
                <span className="text-[10px] font-mono font-bold text-[#475569] dark:text-[#94A3B8]">
                  {(value.heroExtraButtons || []).length} / 3
                </span>
              </div>

              {(value.heroExtraButtons || []).length > 0 && (
                <div className="space-y-1.5">
                  {(value.heroExtraButtons || []).map((btn) => (
                    <div
                      key={btn.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-black truncate">{btn.label}</span>
                        <span className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                          ·{' '}
                          {btn.action === 'whatsapp'
                            ? 'واتساب'
                            : btn.action === 'url'
                            ? btn.url || 'رابط مخصص'
                            : 'نزول للمنتجات'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveButton(btn.id)}
                        className="p-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
                        title="حذف الزر"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {(value.heroExtraButtons || []).length < 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={newBtnLabel}
                    onChange={(e) => setNewBtnLabel(e.target.value)}
                    placeholder="اسم الزر (مثال: اطلب واتساب)"
                    className="sm:col-span-4 h-9 px-2.5 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                  />
                  <select
                    value={newBtnAction}
                    onChange={(e) => setNewBtnAction(e.target.value as HeroButtonAction)}
                    className="sm:col-span-3 h-9 px-2 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                  >
                    <option value="whatsapp">فتح واتساب</option>
                    <option value="scroll_catalog">تصفح المنتجات</option>
                    <option value="url">فتح رابط مخصص</option>
                  </select>
                  <select
                    value={newBtnVariant}
                    onChange={(e) => setNewBtnVariant(e.target.value as HeroButtonVariant)}
                    className="sm:col-span-3 h-9 px-2 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                  >
                    <option value="glass">زجاجي شفاف</option>
                    <option value="outline">إطار أبيض أنيق</option>
                    <option value="primary">بلون السمة البارز</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddButton}
                    className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                  {(newBtnAction === 'url' || newBtnAction === 'whatsapp') && (
                    <input
                      type="text"
                      value={newBtnUrl}
                      onChange={(e) => setNewBtnUrl(e.target.value)}
                      placeholder={
                        newBtnAction === 'whatsapp'
                          ? 'رقم واتساب (اختياري — لو فاضي يستخدم رقم المتجر)'
                          : 'الرابط (مثال: https://...)'
                      }
                      dir="ltr"
                      className="sm:col-span-12 h-8 px-2.5 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-mono"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Built-in Interactive Mini Live Preview + Drag-to-Position Focal Point & Stretch Toggle */}
          <div className="p-3 rounded-xl bg-[#0C1427]/5 dark:bg-black/25 border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA]">
                معاينة حية وضبط الصورة بالسحب والإفلات:
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-black/10 dark:bg-white/10">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                    previewDevice === 'mobile'
                      ? 'bg-[#0C1427] text-[#FBBF24]'
                      : 'text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>شاشة الموبايل (بالطول)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                    previewDevice === 'desktop'
                      ? 'bg-[#0C1427] text-[#FBBF24]'
                      : 'text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span>شاشة الكمبيوتر (بالعرض)</span>
                </button>
              </div>
            </div>

            {/* Fit Mode (Smart Drag Crop vs Full Stretch) + Reset Focal */}
            {activeMediaMode === 'images' && previewBgSrc && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[10px] font-black">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      patch(
                        previewDevice === 'mobile'
                          ? { heroMobileFit: 'cover' }
                          : { heroDesktopFit: 'cover' }
                      )
                    }
                    className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer transition ${
                      activeFit === 'cover'
                        ? 'bg-[#0C1427] text-[#FBBF24]'
                        : 'text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    <Hand className="w-3 h-3" />
                    <span>تعبئة مع سحب وإفلات ({activeFocalX}%، {activeFocalY}%)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patch(
                        previewDevice === 'mobile'
                          ? { heroMobileFit: 'fill' }
                          : { heroDesktopFit: 'fill' }
                      )
                    }
                    className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer transition ${
                      activeFit === 'fill'
                        ? 'bg-[#0C1427] text-[#FBBF24]'
                        : 'text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>ستريتش كامل للشاشة</span>
                  </button>
                </div>

                {activeFit === 'cover' && (activeFocalX !== 50 || activeFocalY !== 50) && (
                  <button
                    type="button"
                    onClick={() =>
                      patch(
                        previewDevice === 'mobile'
                          ? { heroMobileFocalX: 50, heroMobileFocalY: 50 }
                          : { heroDesktopFocalX: 50, heroDesktopFocalY: 50 }
                      )
                    }
                    className="text-[#C2410C] dark:text-[#FBBF24] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>توسيط الصورة</span>
                  </button>
                )}
              </div>
            )}

            {/* Interactive Preview Stage */}
            <div
              onPointerDown={handleFocalPointerDown}
              onPointerMove={handleFocalPointerMove}
              onPointerUp={handleFocalPointerUp}
              onPointerCancel={handleFocalPointerUp}
              className={`relative overflow-hidden bg-[#0C1427] flex flex-col ${previewVerticalCls} shadow-lg select-none ${
                activeMediaMode === 'images' && activeFit === 'cover' && previewBgSrc
                  ? 'touch-none cursor-grab active:cursor-grabbing'
                  : ''
              } ${
                activeMediaMode === 'youtube_video'
                  ? effectiveYtOrientation === 'shorts'
                    ? 'w-[195px] aspect-[9/16] mx-auto rounded-[24px] border-[3px] border-[#0C1427] dark:border-slate-600'
                    : 'w-full aspect-video rounded-xl border border-[#22355E]'
                  : previewDevice === 'mobile'
                  ? 'w-[195px] aspect-[9/16] mx-auto rounded-[24px] border-[3px] border-[#0C1427] dark:border-slate-600'
                  : 'w-full aspect-video rounded-xl border border-[#22355E]'
              }`}
            >
              {activeMediaMode === 'youtube_video' ? (
                parsedYt ? (
                  <>
                    <img
                      src={`https://i.ytimg.com/vi/${parsedYt.videoId}/hqdefault.jpg`}
                      alt="معاينة فيديو يوتيوب"
                      className="absolute inset-0 w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                      <span className="w-12 h-12 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xl">
                        <Play className="w-5 h-5 fill-current" />
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-[11px] font-bold text-slate-300">
                    الصق رابط فيديو اليوتيوب بالأعلى لعرضه هنا
                  </div>
                )
              ) : (
                value.heroImageVisible &&
                previewBgSrc && (
                  <>
                    <img
                      src={previewBgSrc}
                      alt=""
                      draggable={false}
                      style={{
                        opacity: safeOpacity,
                        objectPosition:
                          activeMediaMode === 'images'
                            ? `${activeFocalX}% ${activeFocalY}%`
                            : '50% 50%',
                      }}
                      className={`absolute inset-0 w-full h-full pointer-events-none ${
                        activeMediaMode === 'images' && activeFit === 'fill'
                          ? 'object-fill'
                          : 'object-cover'
                      }`}
                    />
                    {showTextAndButtons && (
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/20 pointer-events-none" />
                    )}
                  </>
                )
              )}

              {activeMediaMode === 'images' && activeFit === 'cover' && previewBgSrc && (
                <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-black inline-flex items-center gap-1 pointer-events-none">
                  <Hand className="w-2.5 h-2.5 text-[#FBBF24]" />
                  <span>اسحب لضبط الصورة</span>
                </div>
              )}

              {showTextAndButtons && (
                <div
                  style={
                    safeOffsetX !== 0 || safeOffsetY !== 0
                      ? {
                          transform: `translate(${Math.round(safeOffsetX * 0.45)}px, ${Math.round(safeOffsetY * 0.45)}px)`,
                        }
                      : undefined
                  }
                  className={`relative z-10 p-3.5 flex flex-col gap-1.5 text-white max-w-[90%] pointer-events-none ${previewHorizontalCls}`}
                >
                  {previewEyebrow && (
                    <span className="text-[9px] font-black text-[#FDE68A]">{previewEyebrow}</span>
                  )}
                  <h4 className="text-xs sm:text-sm font-black leading-snug">{previewTitle}</h4>
                  {previewSubtitle && (
                    <p className="text-[9px] text-white/85 line-clamp-2">{previewSubtitle}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {previewPrimaryCta && (
                      <span
                        style={{ backgroundColor: accentBg, color: accentInk }}
                        className="px-2.5 py-1 rounded-lg text-[9px] font-black"
                      >
                        {previewPrimaryCta}
                      </span>
                    )}
                    {(value.heroExtraButtons || []).map((b) => (
                      <span
                        key={b.id}
                        className="px-2 py-1 rounded-lg bg-white/20 border border-white/35 text-white text-[9px] font-black"
                      >
                        {b.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
