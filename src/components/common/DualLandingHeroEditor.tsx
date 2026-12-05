import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Move,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  HeroButtonAction,
  HeroButtonVariant,
  HeroCustomButton,
  HeroHorizontalAlign,
  HeroVerticalAlign,
  clampHeroOffset,
  clampHeroOpacity,
} from '../../types/heroLanding';
import {
  AlshamsMediaFolder,
  compressUploadAndReplaceMedia,
  deleteReplacedMediaIfStored,
} from '../../services/mediaStorageService';

export interface DualLandingHeroEditorValue {
  heroEnabled?: boolean;
  heroImageVisible: boolean;
  heroDesktopBg: string;
  heroMobileBg: string;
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
  /** Called immediately on any local field edit */
  onChange: (next: DualLandingHeroEditorValue) => void;
  /** Optional immediate cloud sync callback called automatically after upload/removal */
  onAutoCloudSync?: (next: DualLandingHeroEditorValue) => Promise<void> | void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

export const DualLandingHeroEditor: React.FC<DualLandingHeroEditorProps> = ({
  title = 'صور الواجهة الترحيبية (للكمبيوتر وللموبايل) والتحكم الكامل',
  subtitle = 'كل صورة تُرفع يتم ضغطها تلقائياً لكيلوبايت خفيفة ويتم حذف الصورة القديمة تلقائياً حفاظاً على المساحة.',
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
  onChange,
  onAutoCloudSync,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('mobile');
  const [uploadingTarget, setUploadingTarget] = useState<'desktop' | 'mobile' | null>(null);
  const [lastCompressionNote, setLastCompressionNote] = useState<string>('');

  // Quick add extra button state
  const [newBtnLabel, setNewBtnLabel] = useState('');
  const [newBtnAction, setNewBtnAction] = useState<HeroButtonAction>('whatsapp');
  const [newBtnUrl, setNewBtnUrl] = useState('');
  const [newBtnVariant, setNewBtnVariant] = useState<HeroButtonVariant>('glass');

  const safeOpacity = clampHeroOpacity(value.heroImageOpacity, 0.88);
  const opacityPct = Math.round(safeOpacity * 100);
  const safeOffsetY = clampHeroOffset(value.heroTextOffsetY);
  const safeOffsetX = clampHeroOffset(value.heroTextOffsetX);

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
        filePrefix: `${filePrefix}-${target}`,
        maxWidth: target === 'desktop' ? 1440 : 960,
        maxHeight: target === 'desktop' ? 960 : 1680,
        targetMaxKb: 85,
        initialQuality: 0.82,
      });

      const next = patch({
        [target === 'desktop' ? 'heroDesktopBg' : 'heroMobileBg']: url,
        heroImageVisible: true,
        ...(showHeroEnabledToggle ? { heroEnabled: true } : {}),
      });

      setPreviewDevice(target);
      const cleanMsg =
        target === 'desktop'
          ? `تم ضغط صورة شاشة الكمبيوتر إلى ${sizeKb} كيلوبايت${deletedOld ? ' وحذف الصورة القديمة تلقائياً' : ''} ومزامنتها.`
          : `تم ضغط صورة شاشة الموبايل إلى ${sizeKb} كيلوبايت${deletedOld ? ' وحذف الصورة القديمة تلقائياً' : ''} ومزامنتها.`;
      setLastCompressionNote(cleanMsg);
      onNotifySuccess?.(cleanMsg);
      if (onAutoCloudSync) {
        await onAutoCloudSync(next);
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
      mode === 'default'
        ? target === 'desktop'
          ? defaultDesktopBg
          : defaultMobileBg
        : '';

    const next = patch({
      [target === 'desktop' ? 'heroDesktopBg' : 'heroMobileBg']: replacement,
    });

    if (previousUrl && previousUrl !== replacement) {
      await deleteReplacedMediaIfStored(previousUrl).catch(() => false);
    }

    onNotifySuccess?.(
      mode === 'default'
        ? 'تمت استعادة الصورة الافتراضية وحذف الصورة القديمة من المساحة.'
        : 'تم حذف الصورة القديمة من المساحة بنجاح.'
    );
    if (onAutoCloudSync) {
      await onAutoCloudSync(next);
    }
  };

  const handleAddButton = () => {
    const label = newBtnLabel.trim();
    if (!label) {
      onNotifyError?.('اكتب اسم الزر أولاً (مثال: تواصل واتساب أو عروض اليوم)');
      return;
    }
    const created: HeroCustomButton = {
      id: `hbtn_${Date.now()}`,
      label,
      action: newBtnAction,
      url: newBtnUrl.trim() || undefined,
      variant: newBtnVariant,
    };
    patch({
      heroExtraButtons: [...(value.heroExtraButtons || []), created].slice(0, 3),
    });
    setNewBtnLabel('');
    setNewBtnUrl('');
  };

  const handleRemoveButton = (id: string) => {
    patch({
      heroExtraButtons: (value.heroExtraButtons || []).filter((b) => b.id !== id),
    });
  };

  const previewBgSrc =
    previewDevice === 'mobile'
      ? value.heroMobileBg || value.heroDesktopBg || defaultMobileBg || defaultDesktopBg
      : value.heroDesktopBg || defaultDesktopBg;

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
    <div
      className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-4 space-y-4"
      dir="rtl"
    >
      {/* Header + Show/Hide Toggles */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {showHeroEnabledToggle && (
            <button
              type="button"
              onClick={() => patch({ heroEnabled: value.heroEnabled === false })}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 cursor-pointer border transition ${
                value.heroEnabled !== false
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8] border-[#D4CCBC] dark:border-[#22355E]'
              }`}
            >
              {value.heroEnabled !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{value.heroEnabled !== false ? 'الواجهة ظاهرة' : 'الواجهة مخفية'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => patch({ heroImageVisible: !value.heroImageVisible })}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 cursor-pointer border transition ${
              value.heroImageVisible
                ? 'bg-[#0C1427] text-[#FBBF24] border-[#0C1427] dark:bg-[#EA580C] dark:text-white dark:border-[#EA580C]'
                : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8] border-[#D4CCBC] dark:border-[#22355E]'
            }`}
          >
            {value.heroImageVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{value.heroImageVisible ? 'صورة الخلفية ظاهرة' : 'صورة الخلفية مخفية'}</span>
          </button>
        </div>
      </div>

      {lastCompressionNote && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-[11px] font-black">
          {lastCompressionNote}
        </div>
      )}

      {/* Dual Uploader Cards: Desktop Landscape vs Mobile Portrait */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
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
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[11px] font-bold text-slate-400 px-3 text-center">
                لم يتم رفع صورة لشاشة الكمبيوتر بعد
              </span>
            )}
          </div>

          <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
            تظهر بملء عرض شاشة الكمبيوتر والتابلت (بالعرض)
          </p>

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
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[10px] font-bold text-slate-400 px-2 text-center">
                بدون صورة موبايل
              </span>
            )}
          </div>

          <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] text-center">
            تظهر بملء شاشة الموبايل بالطول كصفحة هبوط كاملة
          </p>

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

      {/* Opacity Slider + Text Position + Fine X/Y Nudge */}
      <div className="p-3.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
        {/* Continuous Opacity Control */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="font-black text-[#0C1427] dark:text-[#F7F3EA]">
              درجة وضوح وشفافية صورة الخلفية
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

        {/* Text & Buttons Position Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4CCBC]/70 dark:border-[#22355E]">
          {/* Vertical Position */}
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

          {/* Horizontal Alignment */}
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
      </div>

      {/* Extra Custom CTA Buttons Manager */}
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

      {/* Built-in Interactive Mini Live Preview (Computer 16:9 vs Phone 9:16) */}
      <div className="p-3 rounded-xl bg-[#0C1427]/5 dark:bg-black/25 border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA]">
            معاينة فورية لشكل الواجهة على الموبايل والكمبيوتر:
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

        <div
          className={`relative overflow-hidden bg-[#0C1427] flex flex-col ${previewVerticalCls} shadow-lg ${
            previewDevice === 'mobile'
              ? 'w-[195px] aspect-[9/16] mx-auto rounded-[24px] border-[3px] border-[#0C1427] dark:border-slate-600'
              : 'w-full aspect-video rounded-xl border border-[#22355E]'
          }`}
        >
          {value.heroImageVisible && previewBgSrc && (
            <>
              <img
                src={previewBgSrc}
                alt=""
                style={{ opacity: safeOpacity }}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/20" />
            </>
          )}

          <div
            style={
              safeOffsetX !== 0 || safeOffsetY !== 0
                ? {
                    transform: `translate(${Math.round(safeOffsetX * 0.45)}px, ${Math.round(safeOffsetY * 0.45)}px)`,
                  }
                : undefined
            }
            className={`relative z-10 p-3.5 flex flex-col gap-1.5 text-white max-w-[90%] ${previewHorizontalCls}`}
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
        </div>
      </div>
    </div>
  );
};
