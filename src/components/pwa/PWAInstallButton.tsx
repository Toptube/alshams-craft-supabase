import React, { useMemo, useState } from 'react';
import {
  Smartphone,
  Download,
  Share,
  PlusSquare,
  CheckCircle2,
  X,
  Monitor,
  Apple,
  MoreVertical,
  Sparkles,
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

type InstallPlatformTab = 'android' | 'ios' | 'desktop';

function detectUserPlatformTab(isIOS: boolean): InstallPlatformTab {
  if (isIOS) return 'ios';
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return 'android';
  }
  return 'desktop';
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

  const detectedPlatform = useMemo(() => detectUserPlatformTab(isIOS), [isIOS]);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [selectedTab, setSelectedTab] = useState<InstallPlatformTab>(detectedPlatform);

  if (isInstalled && !showWhenInstalled) {
    return null;
  }

  const handleTriggerClick = () => {
    if (isInstalled) return;
    setSelectedTab(detectedPlatform);
    setShowInstallModal(true);
  };

  const handleInstantNativeInstall = async () => {
    const outcome = await install();
    if (outcome === 'accepted') {
      setShowInstallModal(false);
    }
  };

  const renderInstallModal = () => {
    if (!showInstallModal) return null;

    const tabs: Array<{
      id: InstallPlatformTab;
      label: string;
      icon: React.ReactNode;
    }> = [
      { id: 'android', label: 'أندرويد', icon: <Smartphone className="w-4 h-4 shrink-0" /> },
      { id: 'ios', label: 'آيفون iOS', icon: <Apple className="w-4 h-4 shrink-0" /> },
      { id: 'desktop', label: 'كمبيوتر', icon: <Monitor className="w-4 h-4 shrink-0" /> },
    ];

    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#060B18]/75 backdrop-blur-xs"
        dir="rtl"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowInstallModal(false);
        }}
      >
        <div className="w-full max-w-md rounded-3xl bg-[#FAF6EE] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl overflow-hidden text-right">
          {/* Header */}
          <div className="p-4 bg-[#0B152B] text-white flex items-center justify-between gap-2 border-b border-[#EA580C]/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                <Download className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black truncate">تثبيت تطبيق الشمساوية</h3>
                <p className="text-[11px] text-[#CBD5E1] truncate">
                  تثبيت مباشر بدون تحميل ملفات · يعمل مثل التطبيق الأصلي
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* زر التثبيت الفوري بضغطة واحدة لو المتصفح جاهز */}
            {canNativeInstall && (
              <button
                type="button"
                onClick={handleInstantNativeInstall}
                disabled={installing}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-l from-[#EA580C] to-[#C2410C] hover:from-[#C2410C] hover:to-[#9A3412] disabled:opacity-65 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer transition"
              >
                <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                <span>{installing ? 'جاري التثبيت الآن...' : 'تثبيت فوري على جهازك بضغطة واحدة'}</span>
              </button>
            )}

            {/* أزرار اختيار النظام (أندرويد · آيفون · كمبيوتر) */}
            <div className="grid grid-cols-3 gap-2">
              {tabs.map((tab) => {
                const active = selectedTab === tab.id;
                const isCurrent = detectedPlatform === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedTab(tab.id)}
                    className={`relative py-2.5 px-2 rounded-2xl border text-xs font-black flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                      active
                        ? 'bg-[#0C1427] text-[#FBBF24] border-[#EA580C] shadow-xs'
                        : 'bg-[#F2ECE1] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                    }`}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                    {isCurrent && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-600/20 text-emerald-700 dark:text-emerald-300">
                        جهازك
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* محتوى كل منصة */}
            {selectedTab === 'android' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>التثبيت على موبايل أندرويد (Chrome)</span>
                </div>
                {canNativeInstall ? (
                  <p className="text-[11px] leading-relaxed font-bold">
                    اضغط زر <span className="text-[#EA580C]">«تثبيت فوري»</span> بالأعلى وسيتم تثبيت التطبيق تلقائياً بأيقونة الشمساوية على شاشتك الرئيسية خلال ثانيتين.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                    <p>
                      1. اضغط على الثلاث نقاط <MoreVertical className="w-3.5 h-3.5 inline text-[#EA580C]" /> في أعلى متصفح Chrome.
                    </p>
                    <p>
                      2. اختر <span className="text-[#EA580C]">«تثبيت التطبيق / Install app»</span> أو <span className="text-[#EA580C]">«الإضافة إلى الشاشة الرئيسية»</span>.
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      التثبيت آمن ومباشر بدون تحذيرات مصادر غير معروفة وبالتحديث التلقائي الدائم.
                    </p>
                  </div>
                )}
              </div>
            )}

            {selectedTab === 'ios' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Apple className="w-4 h-4 text-[#0C1427] dark:text-white shrink-0" />
                  <span>التثبيت على آيفون وآيباد (Safari)</span>
                </div>
                <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                  <p>
                    1. افتح الرابط من متصفح <strong>Safari</strong> واضغط زر المشاركة{' '}
                    <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" /> بالأسفل.
                  </p>
                  <p>
                    2. اسحب لأعلى واختر <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" />{' '}
                    <span className="text-[#EA580C]">«إضافة إلى الشاشة الرئيسية»</span> ثم اضغط <strong>إضافة</strong>.
                  </p>
                </div>
              </div>
            )}

            {selectedTab === 'desktop' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Monitor className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>التثبيت على الكمبيوتر (Windows / Mac)</span>
                </div>
                {canNativeInstall ? (
                  <p className="text-[11px] leading-relaxed font-bold">
                    اضغط زر <span className="text-[#EA580C]">«تثبيت فوري»</span> بالأعلى ليظهر برنامج الشمساوية مباشرة على سطح المكتب وفي قائمة ابدأ بدون أي ملفات تثبيت خارجية.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                    <p>
                      1. من متصفح <strong>Chrome</strong> أو <strong>Microsoft Edge</strong> اضغط على أيقونة التثبيت <Download className="w-3.5 h-3.5 inline text-[#EA580C]" /> الموجودة داخل شريط العنوان بالأعلى.
                    </p>
                    <p>
                      2. اضغط <span className="text-[#EA580C]">«تثبيت / Install»</span> ليفتح معك كبرنامج مستقل على سطح المكتب فوراً.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Top bar compact icon inside authenticated Navbar — ALWAYS visible when not yet installed!
  if (variant === 'navbar') {
    return (
      <>
        <button
          type="button"
          onClick={handleTriggerClick}
          disabled={installing}
          aria-label="تثبيت تطبيق الشمساوية"
          title="تثبيت تطبيق الشمساوية (أندرويد · آيفون · كمبيوتر)"
          className={`inline-flex items-center justify-center ${
            compact ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8 sm:w-9 sm:h-9'
          } rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white border border-[#FDBA74]/60 shadow-xs transition cursor-pointer shrink-0 ${className}`}
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        </button>
        {renderInstallModal()}
      </>
    );
  }

  // Top bar compact icon on public landing / about / funnel header — ALWAYS visible when not yet installed!
  if (variant === 'landing') {
    return (
      <>
        <button
          type="button"
          onClick={handleTriggerClick}
          disabled={installing}
          aria-label="تثبيت تطبيق الشمساوية"
          title="تثبيت تطبيق الشمساوية (أندرويد · آيفون · كمبيوتر)"
          style={buttonStyle}
          className={`w-8 h-8 sm:w-10 sm:h-10 ${buttonRadiusClass} border flex items-center justify-center shrink-0 hover:opacity-85 transition cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
        </button>
        {renderInstallModal()}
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
                أندرويد · آيفون · كمبيوتر
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTriggerClick}
            disabled={installing}
            className="px-3 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black transition cursor-pointer shrink-0 flex items-center gap-1 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{installing ? 'جاري...' : 'تثبيت'}</span>
          </button>
        </div>
      </div>
      {renderInstallModal()}
    </>
  );
};
