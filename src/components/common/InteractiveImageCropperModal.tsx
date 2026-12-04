import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export type CropMode = 'cover' | 'avatar';

interface InteractiveImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  mode: CropMode;
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const MODE_CONFIG: Record<
  CropMode,
  {
    aspect: number; // width / height
    outputWidth: number;
    outputHeight: number;
    quality: number;
    defaultTitle: string;
    hint: string;
    isCircle: boolean;
  }
> = {
  cover: {
    aspect: 16 / 5,
    outputWidth: 1280,
    outputHeight: 400,
    quality: 0.84,
    defaultTitle: 'ضبط موضع وحجم صورة الغلاف',
    hint: 'اسحب الصورة للأعلى أو الأسفل أو الجانبين وكبّرها حتى يظهر الجزء الأجمل داخل الإطار تماماً مثل فيسبوك.',
    isCircle: false,
  },
  avatar: {
    aspect: 1,
    outputWidth: 480,
    outputHeight: 480,
    quality: 0.85,
    defaultTitle: 'ضبط موضع وحجم صورتك الشخصية',
    hint: 'اسحب الصورة لتوسيط وجهك أو شعارك داخل الدائرة، واستخدم التكبير لضبط المقاس المثالي.',
    isCircle: true,
  },
};

export const InteractiveImageCropperModal: React.FC<InteractiveImageCropperModalProps> = ({
  isOpen,
  imageSrc,
  mode,
  title,
  onCancel,
  onConfirm,
}) => {
  const cfg = MODE_CONFIG[mode];
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imgNatural, setImgNatural] = useState<{ w: number; h: number } | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 480, h: mode === 'cover' ? 150 : 280 });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [safeDisplaySrc, setSafeDisplaySrc] = useState<string | null>(imageSrc);
  const [cropError, setCropError] = useState<string>('');

  // Measure crop frame whenever modal opens or window resizes
  const measureFrame = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setFrameSize({ w: rect.width, h: rect.height });
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    let revokedUrl: string | null = null;
    let active = true;
    setZoom(1.08);
    setOffset({ x: 0, y: 0 });
    setImgNatural(null);
    setCropError('');

    if (imageSrc.startsWith('data:') || imageSrc.startsWith('blob:')) {
      setSafeDisplaySrc(imageSrc);
    } else {
      // Fetch remote cloud image as same-origin blob so canvas export NEVER throws CORS SecurityError!
      setSafeDisplaySrc(imageSrc);
      fetch(imageSrc, { mode: 'cors' })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!active || !blob) return;
          revokedUrl = URL.createObjectURL(blob);
          setSafeDisplaySrc(revokedUrl);
        })
        .catch(() => {});
    }

    const id = window.setTimeout(measureFrame, 40);
    window.addEventListener('resize', measureFrame);
    return () => {
      active = false;
      window.clearTimeout(id);
      window.removeEventListener('resize', measureFrame);
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [isOpen, imageSrc, mode, measureFrame]);

  // Compute minimum scale so the image ALWAYS covers the entire crop frame (cover-fit)
  const getCoverDimensions = useCallback(
    (z: number) => {
      if (!imgNatural || imgNatural.w <= 0 || imgNatural.h <= 0) {
        return { drawW: frameSize.w * z, drawH: frameSize.h * z };
      }
      const scaleCover = Math.max(frameSize.w / imgNatural.w, frameSize.h / imgNatural.h);
      return {
        drawW: imgNatural.w * scaleCover * z,
        drawH: imgNatural.h * scaleCover * z,
      };
    },
    [imgNatural, frameSize]
  );

  // Clamp pan offset so image edges never pull inside the crop frame
  const clampOffset = useCallback(
    (rawX: number, rawY: number, z: number) => {
      const { drawW, drawH } = getCoverDimensions(z);
      const maxX = Math.max(0, (drawW - frameSize.w) / 2);
      const maxY = Math.max(0, (drawH - frameSize.h) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, rawX)),
        y: Math.max(-maxY, Math.min(maxY, rawY)),
      };
    },
    [getCoverDimensions, frameSize]
  );

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, frameSize, imgNatural, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((prev) => Number(Math.max(1, Math.min(3, prev + delta)).toFixed(2)));
  };

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img || !imgNatural) return;
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = cfg.outputWidth;
      canvas.height = cfg.outputHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0C1427';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const { drawW, drawH } = getCoverDimensions(zoom);
      const scaleToOutX = cfg.outputWidth / frameSize.w;
      const scaleToOutY = cfg.outputHeight / frameSize.h;

      const outDrawW = drawW * scaleToOutX;
      const outDrawH = drawH * scaleToOutY;
      const outX = (cfg.outputWidth - outDrawW) / 2 + offset.x * scaleToOutX;
      const outY = (cfg.outputHeight - outDrawH) / 2 + offset.y * scaleToOutY;

      ctx.drawImage(img, outX, outY, outDrawW, outDrawH);
      const dataUrl = canvas.toDataURL('image/jpeg', cfg.quality);
      onConfirm(dataUrl);
    } catch {
      setCropError('تعذر قص هذه الصورة مباشرة — جرّب رفع الصورة من جهازك مرة أخرى.');
    } finally {
      setExporting(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  const { drawW, drawH } = getCoverDimensions(zoom);

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title || cfg.defaultTitle}
    >
      <div className="w-full max-w-2xl rounded-3xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
              <Move className="w-4 h-4 text-[#EA580C] shrink-0" />
              <span className="truncate">{title || cfg.defaultTitle}</span>
            </h3>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8] mt-0.5">
              {cfg.hint}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-9 h-9 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center text-[#475569] dark:text-[#94A3B8] hover:text-rose-500 cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Drag & Zoom Stage */}
        <div className="p-4 sm:p-6 bg-[#0A1020] flex flex-col items-center justify-center gap-3 select-none">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{
              aspectRatio: `${cfg.aspect}`,
              touchAction: 'none',
            }}
            className={`relative overflow-hidden border-2 border-[#EA580C] shadow-2xl ${
              cfg.isCircle
                ? 'w-64 sm:w-72 rounded-full'
                : 'w-full rounded-2xl'
            } ${dragging ? 'cursor-grabbing' : 'cursor-grab'} bg-[#060B18]`}
          >
            <img
              ref={imgRef}
              src={safeDisplaySrc || imageSrc}
              crossOrigin={safeDisplaySrc && /^https?:\/\//i.test(safeDisplaySrc) ? 'anonymous' : undefined}
              alt="معاينة القص"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setImgNatural({ w: el.naturalWidth || 1, h: el.naturalHeight || 1 });
                measureFrame();
              }}
              style={{
                width: `${drawW}px`,
                height: `${drawH}px`,
                left: '50%',
                top: '50%',
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                maxWidth: 'none',
                maxHeight: 'none',
              }}
              className="absolute pointer-events-none select-none"
            />

            {/* Rule-of-thirds subtle alignment grid */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="w-full h-full grid grid-cols-3 grid-rows-3 opacity-30">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/40" />
                ))}
              </div>
            </div>

            {/* Drag affordance badge */}
            {!dragging && (
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 pointer-events-none px-3 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap">
                <Move className="w-3.5 h-3.5 text-[#FBBF24]" />
                <span>اسحب الصورة لتحريكها</span>
              </div>
            )}
          </div>

          {/* Zoom Controls */}
          <div className="w-full max-w-md flex items-center gap-3 pt-1" dir="ltr">
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.max(1, z - 0.15).toFixed(2)))}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="تصغير"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-[#EA580C] cursor-pointer"
              aria-label="نسبة التكبير"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.min(3, z + 0.15).toFixed(2)))}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="تكبير"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono font-bold text-slate-300 w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
          </div>
          {cropError && (
            <p className="text-xs font-bold text-rose-400 text-center">{cropError}</p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#475569] dark:text-[#CBD5E1] hover:border-[#EA580C] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة التوسيط</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#475569] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleConfirmCrop}
              disabled={exporting || !imgNatural}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>{exporting ? 'جارٍ التجهيز...' : 'اعتماد وحفظ الموضع'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
