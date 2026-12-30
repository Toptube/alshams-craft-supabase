import React, { useMemo, useState } from 'react';
import { ShieldCheck, Smartphone, ChevronDown, ChevronUp, Settings, X, CheckCircle2 } from 'lucide-react';
import { openNativeAppSettings } from '../../lib/shamsNativeBridge';

export interface KeepAliveGuideModalProps {
  isOpen: boolean;
  manufacturer?: string;
  onClose: () => void;
}

interface ManufacturerGuide {
  id: 'samsung' | 'xiaomi' | 'bbk' | 'huawei';
  name: string;
  keywords: string[];
  steps: string;
}

const MANUFACTURER_GUIDES: ManufacturerGuide[] = [
  {
    id: 'samsung',
    name: 'سامسونج',
    keywords: ['samsung'],
    steps:
      'الإعدادات ← العناية بالبطارية ← حدود استخدام الخلفية ← شيل الشمساوية من «التطبيقات النائمة» و«التطبيقات النائمة بعمق».',
  },
  {
    id: 'xiaomi',
    name: 'شاومي / ريدمي',
    keywords: ['xiaomi', 'redmi', 'poco', 'blackshark'],
    steps:
      'الإعدادات ← التطبيقات ← الشمساوية ← التشغيل التلقائي (فعّله) ← توفير البطارية ← «بدون قيود».',
  },
  {
    id: 'bbk',
    name: 'فيفو / أوبو / ريلمي',
    keywords: ['vivo', 'oppo', 'realme', 'oneplus', 'iqoo'],
    steps: 'مدير التطبيقات ← التشغيل التلقائي ← فعّل الشمساوية.',
  },
  {
    id: 'huawei',
    name: 'هواوي',
    keywords: ['huawei', 'honor'],
    steps: 'إعدادات التطبيقات ← التشغيل ← إدارة يدوية ← فعّل التلاتة.',
  },
];

function detectManufacturerId(manufacturer?: string): ManufacturerGuide['id'] | null {
  const norm = (manufacturer || '').trim().toLowerCase();
  if (!norm) return null;
  for (const guide of MANUFACTURER_GUIDES) {
    if (guide.keywords.some((kw) => norm.includes(kw))) {
      return guide.id;
    }
  }
  return null;
}

export const KeepAliveGuideModal: React.FC<KeepAliveGuideModalProps> = ({
  isOpen,
  manufacturer,
  onClose,
}) => {
  const [showOtherDevices, setShowOtherDevices] = useState(false);

  const detectedId = useMemo(() => detectManufacturerId(manufacturer), [manufacturer]);

  const primaryGuide = useMemo(
    () => (detectedId ? MANUFACTURER_GUIDES.find((g) => g.id === detectedId) || null : null),
    [detectedId]
  );

  const otherGuides = useMemo(
    () => (detectedId ? MANUFACTURER_GUIDES.filter((g) => g.id !== detectedId) : MANUFACTURER_GUIDES),
    [detectedId]
  );

  if (!isOpen) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[150] bg-[#061518]/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0B2C2D] border border-[#FBBF24]/50 text-[#F7F3EA] shadow-2xl p-4 sm:p-5 space-y-4 text-right"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#FBBF24]/25 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FBBF24]/15 border border-[#FBBF24]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#FBBF24]" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#FBBF24]">خلّي الشمساوية شغالة</h2>
              <p className="text-[11px] text-[#CBD5E1] leading-snug mt-0.5">
                خطوة واحدة من إعدادات جهازك بتمنع النظام من قفل الجوهرة والإشعارات بعد ساعات.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F7F3EA] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Detected Device Section (Shown First) */}
        {primaryGuide ? (
          <div className="rounded-xl bg-[#113D3F] border border-[#FBBF24]/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#FBBF24] shrink-0" />
                <span className="text-sm font-black text-white">{primaryGuide.name}</span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#EA580C] text-white text-[10px] font-black">
                جهازك الحالي
              </span>
            </div>
            <p className="text-xs text-[#F7F3EA] leading-relaxed font-bold">
              {primaryGuide.steps}
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-[#113D3F] border border-[#FBBF24]/40 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#FBBF24] shrink-0" />
              <span className="text-sm font-black text-white">
                {manufacturer ? `جهازك (${manufacturer})` : 'إعدادات حماية الخلفية'}
              </span>
            </div>
            <p className="text-xs text-[#F7F3EA] leading-relaxed font-bold">
              افتح إعدادات التطبيق ← البطارية ← اختر «بدون قيود» أو «غير مقيّد»، وتأكد من تفعيل التشغيل التلقائي إن وُجد.
            </p>
          </div>
        )}

        {/* Other Manufacturers (Collapsed under «أجهزة تانية») */}
        <div className="rounded-xl border border-white/15 bg-black/20 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOtherDevices((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-black text-[#E2E8F0] hover:bg-white/5 transition cursor-pointer"
          >
            <span>أجهزة تانية ({otherGuides.length})</span>
            {showOtherDevices ? (
              <ChevronUp className="w-4 h-4 text-[#FBBF24]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#FBBF24]" />
            )}
          </button>

          {showOtherDevices && (
            <div className="px-3.5 pb-3 pt-1 space-y-2.5 border-t border-white/10">
              {otherGuides.map((guide) => (
                <div
                  key={guide.id}
                  className="rounded-lg bg-white/5 border border-white/10 p-2.5 space-y-1"
                >
                  <div className="text-xs font-black text-[#FBBF24]">{guide.name}</div>
                  <p className="text-[11px] text-[#E2E8F0] leading-relaxed">{guide.steps}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={() => void openNativeAppSettings()}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>فتح إعدادات التطبيق</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F7F3EA] text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>تم، فهمت</span>
          </button>
        </div>

        <p className="text-[10px] text-[#94A3B8] text-center">
          تقدر ترجع للشاشة دي في أي وقت من «إعدادات حسابي» داخل التطبيق.
        </p>
      </div>
    </div>
  );
};

export default KeepAliveGuideModal;
