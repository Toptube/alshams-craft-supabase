import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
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

interface BrowserEnvInfo {
  platform: InstallPlatformTab;
  isInAppBrowser: boolean;
  isSafari: boolean;
  isFirefox: boolean;
  isChromeOrEdge: boolean;
  isSamsungBrowser: boolean;
}

function detectBrowserEnvironment(isIOS: boolean): BrowserEnvInfo {
  if (typeof navigator === 'undefined') {
    return {
      platform: isIOS ? 'ios' : 'desktop',
      isInAppBrowser: false,
      isSafari: false,
      isFirefox: false,
      isChromeOrEdge: true,
      isSamsungBrowser: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /android/i.test(ua);
  const platform: InstallPlatformTab = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  const isInAppBrowser =
    /FBAN|FBAV|FB_IAB|Instagram|Messenger|WhatsApp|Snapchat|TikTok|BytedanceWebview|Line\/|MicroMessenger|; wv\)/i.test(
      ua
    );
  const isFirefox = /Firefox|FxiOS/i.test(ua);
  const isSamsungBrowser = /SamsungBrowser/i.test(ua);
  const isEdge = /Edg|EdgA|EdgiOS/i.test(ua);
  const isChrome = (/Chrome|CriOS/i.test(ua) && !isEdge && !/OPR|Opera/i.test(ua)) || false;
  const isSafari =
    /Safari/i.test(ua) &&
    !/Chrome|CriOS|FxiOS|Edg|EdgiOS|OPR|OPiOS|SamsungBrowser/i.test(ua) &&
    !isInAppBrowser;

  return {
    platform,
    isInAppBrowser,
    isSafari,
    isFirefox,
    isChromeOrEdge: isChrome || isEdge || isSamsungBrowser,
    isSamsungBrowser,
  };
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

  const browserEnv = useMemo(() => detectBrowserEnvironment(isIOS), [isIOS]);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [selectedTab, setSelectedTab] = useState<InstallPlatformTab>(browserEnv.platform);
  const [copiedLink, setCopiedLink] = useState(false);

  // إغلاق النافذة بزر Escape ومنع التمرير الخلفي فقط أثناء فتحها
  useEffect(() => {
    if (!showInstallModal) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowInstallModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showInstallModal]);

  if (isInstalled && !showWhenInstalled) {
    return null;
  }

  const appInstallUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://alshamsawya.egcraft.workers.dev/';

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(appInstallUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = appInstallUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleTriggerClick = async () => {
    if (isInstalled) return;
    if (canNativeInstall && !installing) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setShowInstallModal(false);
        return;
      }
    }
    setSelectedTab(browserEnv.platform);
    setCopiedLink(false);
    setShowInstallModal(true);
  };

  const handlePlatformSelect = async (tab: InstallPlatformTab) => {
    setSelectedTab(tab);
    // لو المستخدم ضغط على نظام جهازه الفعلي والمتصفح جاهز للتثبيت المباشر، نطلق التثبيت فوراً
    if (tab === browserEnv.platform && canNativeInstall && !installing) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setShowInstallModal(false);
      }
    }
  };

  const handleInstantNativeInstall = async () => {
    const outcome = await install();
    if (outcome === 'accepted') {
      setShowInstallModal(false);
    }
  };

  const renderCopyLinkBox = (targetBrowserName: string, note: string) => (
    <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 p-2.5 space-y-2">
      <div className="flex items-start gap-2 text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>{note}</span>
      </div>
      <button
        type="button"
        onClick={handleCopyLink}
        className="w-full py-2 px-3 rounded-xl bg-[#0C1427] hover:bg-[#172546] text-white text-[11px] font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        {copiedLink ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>تم نسخ الرابط — افتحه الآن في {targetBrowserName}</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            <span>نسخ رابط التطبيق لفتحه في {targetBrowserName}</span>
          </>
        )}
      </button>
    </div>
  );

  const renderInstallModal = () => {
    if (!showInstallModal || typeof document === 'undefined') return null;

    const tabs: Array<{
      id: InstallPlatformTab;
      label: string;
      sub: string;
      icon: React.ReactNode;
    }> = [
      {
        id: 'android',
        label: 'أندرويد',
        sub: 'Android',
        icon: <Smartphone className="w-5 h-5 shrink-0" />,
      },
      {
        id: 'ios',
        label: 'آيفون',
        sub: 'iOS',
        icon: <Apple className="w-5 h-5 shrink-0" />,
      },
      {
        id: 'desktop',
        label: 'ويندوز / كمبيوتر',
        sub: 'Windows & Mac',
        icon: <Monitor className="w-5 h-5 shrink-0" />,
      },
    ];

    const showWrongBrowserForAndroid =
      browserEnv.platform === 'android' && (browserEnv.isInAppBrowser || browserEnv.isFirefox);
    const showWrongBrowserForIOS =
      browserEnv.platform === 'ios' && !browserEnv.isSafari;
    const showWrongBrowserForDesktop =
      browserEnv.platform === 'desktop' && !browserEnv.isChromeOrEdge;

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تثبيت تطبيق الشمساوية"
        dir="rtl"
        onClick={() => setShowInstallModal(false)}
        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-[#060B18]/75 backdrop-blur-xs"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-3xl bg-[#FAF6EE] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl overflow-hidden text-right"
        >
          {/* شريط العنوان الثابت + زر الإغلاق الواضح */}
          <div className="px-4 py-3.5 bg-[#0B152B] text-white flex items-center justify-between gap-2 border-b border-[#EA580C]/40 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                <Download className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black truncate">تثبيت تطبيق الشمساوية</h3>
                <p className="text-[11px] text-[#CBD5E1] truncate">
                  اختر نوع جهازك للبدء الفوري
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              aria-label="إغلاق النافذة"
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* محتوى النافذة قابل للتمرير عند الشاشات الصغيرة */}
          <div className="p-4 space-y-3.5 overflow-y-auto">
            {/* الثلاث أيقونات: أندرويد · آيفون · ويندوز/كمبيوتر */}
            <div className="grid grid-cols-3 gap-2">
              {tabs.map((tab) => {
                const active = selectedTab === tab.id;
                const isCurrent = browserEnv.platform === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handlePlatformSelect(tab.id)}
                    className={`relative py-3 px-2 rounded-2xl border text-center flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                      active
                        ? 'bg-[#0C1427] text-[#FBBF24] border-[#EA580C] shadow-sm'
                        : 'bg-[#F2ECE1] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                    }`}
                  >
                    {tab.icon}
                    <span className="text-[11px] font-black leading-tight">{tab.label}</span>
                    <span className="text-[9px] font-bold opacity-75">{tab.sub}</span>
                    {isCurrent && (
                      <span className="mt-0.5 text-[9px] font-black px-1.5 py-0.5 rounded-md bg-emerald-600 text-white">
                        جهازك
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* زر التثبيت المباشر (Setup) إذا كان المتصفح جاهزاً ويطابق النظام المختار */}
            {canNativeInstall && selectedTab === browserEnv.platform && (
              <button
                type="button"
                onClick={handleInstantNativeInstall}
                disabled={installing}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-l from-[#EA580C] to-[#C2410C] hover:from-[#C2410C] hover:to-[#9A3412] disabled:opacity-65 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{installing ? 'جاري التثبيت الآن...' : 'تثبيت التطبيق الآن (ضغطة واحدة)'}</span>
              </button>
            )}

            {/* تعليمات أندرويد */}
            {selectedTab === 'android' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>التثبيت على أندرويد (Google Chrome)</span>
                </div>

                {showWrongBrowserForAndroid &&
                  renderCopyLinkBox(
                    'Google Chrome',
                    browserEnv.isInAppBrowser
                      ? 'أنت فاتح الرابط من داخل تطبيق (مثل فيسبوك أو واتساب). انسخ الرابط وافتحه في متصفح Google Chrome ليتم التثبيت مباشرة.'
                      : 'متصفح Firefox لا يدعم التثبيت المباشر بنفس كفاءة Chrome. انسخ الرابط وافتحه في Google Chrome ثم اضغط تثبيت.'
                  )}

                {canNativeInstall && browserEnv.platform === 'android' ? (
                  <p className="text-[11px] leading-relaxed font-bold">
                    اضغط زر <span className="text-[#EA580C]">«تثبيت التطبيق الآن»</span> بالأعلى وسيظهر التطبيق فوراً بأيقونة الشمساوية على شاشتك الرئيسية.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                    <p>
                      1. افتح الموقع من متصفح <strong>Google Chrome</strong> واضغط على الثلاث نقاط{' '}
                      <MoreVertical className="w-3.5 h-3.5 inline text-[#EA580C]" /> بجانب شريط العنوان.
                    </p>
                    <p>
                      2. اختر <span className="text-[#EA580C]">«تثبيت التطبيق / Install app»</span> أو{' '}
                      <span className="text-[#EA580C]">«الإضافة إلى الشاشة الرئيسية»</span> ثم اضغط <strong>تثبيت</strong>.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* تعليمات آيفون iOS */}
            {selectedTab === 'ios' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Apple className="w-4 h-4 text-[#0C1427] dark:text-white shrink-0" />
                  <span>التثبيت على آيفون وآيباد (Safari)</span>
                </div>

                {(showWrongBrowserForIOS || browserEnv.platform !== 'ios') &&
                  renderCopyLinkBox(
                    'Safari',
                    showWrongBrowserForIOS
                      ? 'التثبيت على الآيفون يتم من متصفح Safari فقط. انسخ الرابط بالأسفل وافتحه في Safari ثم اتبع الخطوتين.'
                      : 'لتثبيت التطبيق على آيفون أو آيباد، انسخ الرابط وافتحه في متصفح Safari.'
                  )}

                <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                  <p>
                    1. داخل متصفح <strong>Safari</strong> اضغط على زر المشاركة{' '}
                    <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" /> أسفل الشاشة.
                  </p>
                  <p>
                    2. اختر <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#EA580C]" />{' '}
                    <span className="text-[#EA580C]">«إضافة إلى الشاشة الرئيسية / Add to Home Screen»</span> ثم اضغط <strong>إضافة</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* تعليمات ويندوز / كمبيوتر */}
            {selectedTab === 'desktop' && (
              <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5 text-xs text-[#1E293B] dark:text-[#E2E8F0]">
                <div className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                  <Monitor className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>التثبيت على ويندوز والكمبيوتر (Chrome / Edge)</span>
                </div>

                {showWrongBrowserForDesktop &&
                  renderCopyLinkBox(
                    'Chrome أو Edge',
                    'متصفحك الحالي لا يدعم التثبيت المباشر على سطح المكتب. انسخ الرابط وافتحه في Google Chrome أو Microsoft Edge ثم اضغط تثبيت.'
                  )}

                {canNativeInstall && browserEnv.platform === 'desktop' ? (
                  <p className="text-[11px] leading-relaxed font-bold">
                    اضغط زر <span className="text-[#EA580C]">«تثبيت التطبيق الآن»</span> بالأعلى ليظهر برنامج الشمساوية مباشرة على سطح المكتب وفي قائمة ابدأ.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-[11px] font-bold leading-relaxed">
                    <p>
                      1. افتح الرابط في متصفح <strong>Google Chrome</strong> أو <strong>Microsoft Edge</strong>.
                    </p>
                    <p>
                      2. اضغط على أيقونة التثبيت <ExternalLink className="w-3.5 h-3.5 inline text-[#EA580C]" /> داخل شريط العنوان بالأعلى ثم اختر{' '}
                      <span className="text-[#EA580C]">«تثبيت / Install»</span>.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* زر إغلاق سفلي واضح */}
          <div className="px-4 py-3 border-t border-[#D4CCBC] dark:border-[#22355E] bg-[#F2ECE1]/70 dark:bg-[#091124] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              اضغط خارج النافذة أو على «إغلاق» للعودة
            </span>
            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="px-4 py-1.5 rounded-xl bg-[#0C1427] dark:bg-[#1E293B] hover:bg-[#1E293B] text-white text-xs font-black cursor-pointer transition"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  // أيقونة التثبيت في شريط التنقل العلوي — ظاهرة دايماً طالما التطبيق غير مثبت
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

  // أيقونة التثبيت في الصفحات العامة (Landing / About)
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

  // بطاقة التثبيت (القائمة الجانبية / شاشة الأذونات)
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
                أندرويد · آيفون · ويندوز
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
