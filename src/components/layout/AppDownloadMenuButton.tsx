import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Download,
  Smartphone,
  Apple,
  Monitor,
  Terminal,
  Share,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import { fetchLatestAndroidOtaManifest } from '../../services/appUpdateService';

const ANDROID_APK_URL =
  'https://github.com/Toptube/alshams-craft-supabase/releases/download/android-latest/alshamsawya-latest.apk';
const WINDOWS_EXE_URL =
  'https://github.com/Toptube/alshams-craft-supabase/releases/download/desktop-latest/alshamsawya-setup.exe';
const LINUX_APPIMAGE_URL =
  'https://github.com/Toptube/alshams-craft-supabase/releases/download/desktop-latest/alshamsawya.AppImage';

function isRunningInstalledOrNative(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // Web fallback
  }
  if (typeof window === 'undefined') return false;
  try {
    if ((window as any)?.alshamsDesktop?.isDesktop === true) {
      return true;
    }
    const proto = String(window.location?.protocol || '').toLowerCase();
    if (proto === 'app:' || proto === 'capacitor:' || proto === 'file:') {
      return true;
    }
    const ua = String(window.navigator?.userAgent || '');
    if (/\bElectron\b/i.test(ua)) {
      return true;
    }
    if (
      window.matchMedia &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: minimal-ui)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        window.matchMedia('(display-mode: window-controls-overlay)').matches)
    ) {
      return true;
    }
    if ((window.navigator as any)?.standalone === true) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export interface AppDownloadMenuButtonProps {
  buttonStyle?: React.CSSProperties;
  buttonRadiusClass?: string;
  sizeClass?: string;
}

export const AppDownloadMenuButton: React.FC<AppDownloadMenuButtonProps> = ({
  buttonStyle,
  buttonRadiusClass,
  sizeClass,
}) => {
  const [hidden, setHidden] = useState<boolean>(() => isRunningInstalledOrNative());
  const [isOpen, setIsOpen] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [androidVersion, setAndroidVersion] = useState<string>('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHidden(isRunningInstalledOrNative());
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(display-mode: standalone)');
    const onChange = () => setHidden(isRunningInstalledOrNative());
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener?.(onChange);
    return () => mq.removeListener?.(onChange);
  }, []);

  useEffect(() => {
    if (hidden) return;
    let active = true;
    fetchLatestAndroidOtaManifest()
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.versionName === 'string' && data.versionName.trim()) {
          setAndroidVersion(data.versionName.trim());
        }
      })
      .catch(() => {
        // ignore network error; download still works without version badge
      });
    return () => {
      active = false;
    };
  }, [hidden]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  if (hidden) return null;

  const hasCustomStyle = Boolean(buttonStyle);
  const resolvedSizeClass = sizeClass || 'w-7 h-7 sm:w-8 sm:h-8';
  const resolvedRadiusClass = buttonRadiusClass || 'rounded-xl';

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="تحميل تطبيق الشمساوية"
        aria-expanded={isOpen}
        title="تحميل تطبيق الشمساوية للأجهزة"
        style={buttonStyle}
        className={
          hasCustomStyle
            ? `${resolvedSizeClass} ${resolvedRadiusClass} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer ${
                isOpen ? 'ring-2 ring-[#EA580C]/35' : ''
              }`
            : `${resolvedSizeClass} ${resolvedRadiusClass} bg-[#E9E2D4] dark:bg-[#132040] border ${
                isOpen
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25'
                  : 'border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
              } text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-center transition cursor-pointer shrink-0`
        }
      >
        <Download
          className={
            hasCustomStyle
              ? 'w-4 h-4 shrink-0'
              : 'w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0B2C2D] dark:text-[#FBBF24] shrink-0'
          }
        />
      </button>

      {isOpen && (
        <div
          dir="rtl"
          role="menu"
          aria-label="تحميل تطبيقات الشمساوية"
          className="fixed sm:absolute left-2 sm:left-auto sm:end-0 top-14 sm:top-full sm:mt-2 w-[292px] sm:w-[320px] rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl p-2.5 z-50 space-y-1.5 text-right"
        >
          <div className="px-2 py-1 border-b border-[#D4CCBC]/70 dark:border-[#22355E] flex items-center justify-between">
            <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
              تحميل تطبيق الشمساوية
            </span>
            <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              اختر جهازك
            </span>
          </div>

          {/* 1. Android (APK) */}
          <a
            href={ANDROID_APK_URL}
            download="alshamsawya-latest.apk"
            rel="noopener noreferrer"
            onClick={() => setIsOpen(false)}
            role="menuitem"
            className="w-full px-2.5 py-2.5 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-600/30 dark:border-emerald-400/30 flex items-center justify-between gap-2.5 transition group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                    أندرويد (APK)
                  </span>
                  {androidVersion && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-mono tabular-nums font-bold">
                      v{androidVersion}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-[#475569] dark:text-[#CBD5E1] block">
                  تحميل مباشر وتثبيت فوري مع الجوهرة العايمة
                </span>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
          </a>

          {/* 2. iPhone (iOS) */}
          <div className="rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#EFE8DA]/70 dark:bg-[#132040]/80 overflow-hidden">
            <button
              type="button"
              role="menuitem"
              onClick={() => setShowIosGuide((v) => !v)}
              className="w-full px-2.5 py-2.5 hover:bg-[#E5DCCB] dark:hover:bg-[#1B2F5E] flex items-center justify-between gap-2.5 transition cursor-pointer text-right"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-800 dark:bg-slate-700 text-white flex items-center justify-center shrink-0">
                  <Apple className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                    آيفون (iOS)
                  </span>
                  <span className="text-[10px] text-[#475569] dark:text-[#CBD5E1] block">
                    تثبيت سريع على الشاشة الرئيسية من سفاري
                  </span>
                </div>
              </div>
              {showIosGuide ? (
                <ChevronUp className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
              )}
            </button>

            {showIosGuide && (
              <div className="px-3 pb-3 pt-1.5 border-t border-[#D4CCBC]/70 dark:border-[#22355E] space-y-2 text-[11px] leading-relaxed text-[#0C1427] dark:text-[#E2E8F0]">
                <div className="flex items-start gap-2">
                  <Share className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FBBF24] shrink-0 mt-0.5" />
                  <p className="font-bold">
                    افتح الموقع في سفاري ← زرار المشاركة ← إضافة إلى الشاشة الرئيسية.
                  </p>
                </div>
                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-[10px] font-bold">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>تنبيه مهم: لازم تفتح الموقع من متصفح سفاري (Safari) مش من كروم.</span>
                </div>
              </div>
            )}
          </div>

          {/* 3. Linux (AppImage) */}
          <a
            href={LINUX_APPIMAGE_URL}
            download="alshamsawya.AppImage"
            rel="noopener noreferrer"
            onClick={() => setIsOpen(false)}
            role="menuitem"
            className="w-full px-2.5 py-2.5 rounded-xl bg-stone-500/10 hover:bg-stone-500/20 dark:bg-stone-500/15 dark:hover:bg-stone-500/25 border border-stone-500/30 dark:border-stone-400/30 flex items-center justify-between gap-2.5 transition group text-right"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-stone-600 dark:bg-stone-500 text-white flex items-center justify-center shrink-0">
                <Terminal className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                  لينكس
                </span>
                <span className="text-[10px] text-[#475569] dark:text-[#CBD5E1] block">
                  AppImage — يعمل على أي توزيعة
                </span>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-stone-600 dark:text-stone-300 shrink-0" />
          </a>

          {/* 4. Windows (EXE) */}
          <a
            href={WINDOWS_EXE_URL}
            download="alshamsawya-setup.exe"
            rel="noopener noreferrer"
            onClick={() => setIsOpen(false)}
            role="menuitem"
            className="w-full px-2.5 py-2.5 rounded-xl bg-sky-600/10 hover:bg-sky-600/20 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 border border-sky-600/30 dark:border-sky-400/30 flex items-center justify-between gap-2.5 transition group text-right"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
                <Monitor className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block">
                  ويندوز (EXE)
                </span>
                <span className="text-[10px] text-[#475569] dark:text-[#CBD5E1] block">
                  مثبّت Windows 10/11
                </span>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-sky-700 dark:text-sky-300 shrink-0" />
          </a>
        </div>
      )}
    </div>
  );
};

export default AppDownloadMenuButton;
