import React, { useState } from 'react';
import {
  Smartphone,
  Download,
  Share,
  PlusSquare,
  CheckCircle2,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'card' | 'landing';
  showWhenInstalled?: boolean;
  compact?: boolean;
  className?: string;
  buttonStyle?: React.CSSProperties;
  buttonRadiusClass?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'card',
  showWhenInstalled = false,
  compact = false,
  className = '',
  buttonStyle,
  buttonRadiusClass = 'rounded-xl',
}) => {
  const {
    isInstalled,
    isIOS,
    canNativeInstall,
    installing,
    install,
  } = usePWAInstall();
  const [showIOSPopover, setShowIOSPopover] = useState(false);

  if (isInstalled && !showWhenInstalled) {
    return null;
  }

  // Only display a real actionable install trigger:
  // - Native 1-tap browser install (Android Chrome / Desktop Chrome / Edge)
  // - Or iOS Safari (which does not support beforeinstallprompt)
  // Never show a dead button that opens a "go click 3 dots in Chrome" lecture!
  const canShowInstallTrigger = !isInstalled && (canNativeInstall || isIOS);

  const handleClick = async () => {
    if (isInstalled) return;
    if (canNativeInstall) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSPopover(true);
    }
  };

  const renderIOSPopover = () => {
    if (!showIOSPopover) return null;
    return (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#060B18]/75 backdrop-blur-sm"
        dir="rtl"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowIOSPopover(false);
        }}
      >
        <div className="w-full max-w-xs rounded-2xl bg-[#FAF6EE] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl overflow-hidden text-right">
          <div className="p-3.5 bg-[#0B152B] text-white flex items-center justify-between gap-2 border-b border-[#EA580C]/40">
            <span className="text-xs font-black flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#FB923C]" />
              <span>تثبيت تطبيق الشمساوية (آيفون)</span>
            </span>
            <button
              type="button"
              onClick={() => setShowIOSPopover(false)}
              aria-label="إغلاق"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-4 space-y-2.5 text-xs font-bold text-[#111827] dark:text-[#F7F3EA]">
            <p className="leading-relaxed">
              1. اضغط على زر المشاركة <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" /> في Safari.
            </p>
            <p className="leading-relaxed">
              2. اختر <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" />{' '}
              <span className="text-[#EA580C]">إضافة إلى الشاشة الرئيسية</span>.
            </p>
          </div>
        </div>
      </div>
    );
  };

  // Top bar compact icon inside authenticated Navbar
  if (variant === 'navbar') {
    if (!canShowInstallTrigger) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          aria-label="تثبيت تطبيق الشمساوية"
          title="تثبيت تطبيق الشمساوية على جهازك الآن"
          className={`inline-flex items-center justify-center ${
            compact ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8 sm:w-9 sm:h-9'
          } rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white border border-[#FDBA74]/60 shadow-xs transition cursor-pointer shrink-0 ${className}`}
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        </button>
        {renderIOSPopover()}
      </>
    );
  }

  // Top bar compact icon on public landing / about / funnel header
  if (variant === 'landing') {
    if (!canShowInstallTrigger) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          aria-label="تثبيت تطبيق الشمساوية"
          title="تثبيت تطبيق الشمساوية على جهازك الآن"
          style={buttonStyle}
          className={`w-8 h-8 sm:w-10 sm:h-10 ${buttonRadiusClass} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
        </button>
        {renderIOSPopover()}
      </>
    );
  }

  // Card variant (SidebarDrawer / PermissionsOnboardingModal)
  if (isInstalled && showWhenInstalled) {
    return (
      <div
        className={`w-full p-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5 text-right ${className}`}
      >
        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black">تطبيق الشمساوية مُثبّت على جهازك</p>
          <p className="text-[11px] opacity-90 leading-snug">
            يعمل في وضع التطبيق المستقل مع تحديثات تلقائية فورية.
          </p>
        </div>
      </div>
    );
  }

  if (!canShowInstallTrigger) {
    return null;
  }

  return (
    <>
      <div
        className={`w-full p-3 rounded-2xl border border-[#EA580C]/45 bg-gradient-to-l from-[#FFEDD5] via-[#F7F3EA] to-[#E9E2D4] dark:from-[#1A2B54] dark:via-[#132040] dark:to-[#0D162E] text-right shadow-2xs ${className}`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                تثبيت تطبيق الشمساوية
              </h4>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] truncate">
                تثبيت فوري وتفعيل الإشعارات تلقائياً
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClick}
            disabled={installing}
            className="px-3 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black transition cursor-pointer shrink-0 flex items-center gap-1 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{installing ? 'جاري...' : 'تثبيت الآن'}</span>
          </button>
        </div>
      </div>
      {renderIOSPopover()}
    </>
  );
};
