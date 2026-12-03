import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, EyeOff, Trash2, X, Loader2, Image as ImageIcon } from 'lucide-react';

interface ProductDeleteConfirmModalProps {
  isOpen: boolean;
  productName: string;
  productImage?: string | null;
  context: 'catalog' | 'store';
  isVisibleInStore?: boolean;
  isDeleting?: boolean;
  onHideInstead?: () => void;
  onConfirmPermanentDelete: () => void;
  onClose: () => void;
}

export const ProductDeleteConfirmModal: React.FC<ProductDeleteConfirmModalProps> = ({
  isOpen,
  productName,
  productImage,
  context,
  isVisibleInStore = true,
  isDeleting = false,
  onHideInstead,
  onConfirmPermanentDelete,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const hideButtonLabel =
    context === 'store'
      ? 'إخفاء من المتجر فقط (تبقى في الكتالوج)'
      : isVisibleInStore
      ? 'إخفاء مؤقت من المتجر فقط (بدلاً من الحذف)'
      : 'أرشفة وإخفاء مؤقت بدلاً من الحذف';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تأكيد حذف المنتج"
      dir="rtl"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-[#060B18]/75 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#FAF6EE] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl overflow-hidden text-right"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-rose-700 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">تأكيد الحذف النهائي</h3>
              <p className="text-[11px] text-rose-100 truncate">
                لا يمكن التراجع عن هذا الإجراء بعد التنفيذ
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#111D38] border border-[#D4CCBC] dark:border-[#22355E]">
            {productImage ? (
              <img
                src={productImage}
                alt={productName}
                className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center text-stone-400 shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                {productName}
              </p>
              <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                سيتم حذف هذا المنتج نهائياً من الكتالوج والمتجر وقاعدة البيانات ومسح صوره من التخزين السحابي.
              </p>
            </div>
          </div>

          {/* اقتراح الإخفاء المؤقت برمز العين بدلاً من الحذف */}
          {onHideInstead && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-2">
              <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
                هل تريد الاحتفاظ بالمنتج وصوره لاحقاً؟ يمكنك إخفاؤه مؤقتاً برمز العين وإعادة إظهاره في أي وقت.
              </p>
              <button
                type="button"
                disabled={isDeleting}
                onClick={onHideInstead}
                className="w-full py-2.5 px-3 rounded-xl bg-[#0C1427] hover:bg-[#172546] dark:bg-amber-500 dark:hover:bg-amber-600 text-white dark:text-[#0C1427] text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>{hideButtonLabel}</span>
              </button>
            </div>
          )}

          {/* أزرار القرار النهائي */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#1A294B] hover:opacity-90 text-[#0C1427] dark:text-[#F7F3EA] text-xs font-black cursor-pointer disabled:opacity-50 transition"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={onConfirmPermanentDelete}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition shadow-sm"
            >
              {isDeleting ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Trash2 className="w-4 h-4 shrink-0" />
              )}
              <span>{isDeleting ? 'جاري الحذف والصور...' : 'نعم، احذف نهائياً'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
