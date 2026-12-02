import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  Share2,
  Copy,
  Check,
  BellRing,
  RefreshCw,
  WifiOff,
  ArrowRight,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { AlShamsBrandLogo } from '../brand/BrandAssets';
import { SharedLandingTopBar, useSharedLandingTheme } from '../landing/SharedLandingTopBar';
import { ShamousaLandingWidget } from '../landing/ShamousaLandingWidget';
import { PWAInstallButton } from './PWAInstallButton';
import { getPublicAppOrigin } from '../../lib/runtimeConfig';

interface AppInstallLandingPageProps {
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  onGoHome: () => void;
  onOpenLogin: () => void;
  onJoinFamily: () => void;
  onJoinSupplier: () => void;
  onOpenMarket: () => void;
  onOpenSuppliersMarket: () => void;
  onOpenAbout: () => void;
  onOpenFunnelPath: (path: string) => void;
}

export const AppInstallLandingPage: React.FC<AppInstallLandingPageProps> = ({
  isDarkMode = false,
  onToggleTheme,
  onGoHome,
  onOpenLogin,
  onJoinFamily,
  onJoinSupplier,
  onOpenMarket,
  onOpenSuppliersMarket,
  onOpenAbout,
  onOpenFunnelPath,
}) => {
  const { theme } = useSharedLandingTheme(isDarkMode);
  const [copied, setCopied] = useState(false);

  const installUrl = `${getPublicAppOrigin() || 'https://alshamsawya.egcraft.workers.dev'}/install-app`;

  const isIos =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  useEffect(() => {
    document.title = 'تثبيت تطبيق الشمساوية على الموبايل | منظومة الشمساوية';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {}
  };

  const handleShareLink = async () => {
    const text = `ثبّت تطبيق «منظومة الشمساوية» مباشرة على موبايلك لاستقبال إشعارات الأوردرات والتحديثات التلقائية:\n${installUrl}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'تطبيق منظومة الشمساوية',
          text,
          url: installUrl,
        });
        return;
      } catch {}
    }
    void handleCopyLink();
  };

  return (
    <div
      dir="rtl"
      style={{ backgroundColor: theme.pageBg, color: theme.inkColor }}
      className="min-h-screen w-full overflow-x-clip font-sans"
    >
      <SharedLandingTopBar
        theme={theme}
        mode="funnel"
        onToggleTheme={onToggleTheme}
        onGoHome={onGoHome}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onJoinFamily}
        onOpenRegisterSupplier={onJoinSupplier}
        onOpenMarketplace={onOpenMarket}
        onOpenSuppliersMarket={onOpenSuppliersMarket}
        onOpenAbout={onOpenAbout}
        onOpenFreeCalculator={() => onOpenFunnelPath('/free-calculator')}
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Hero Card */}
        <section className="rounded-3xl bg-[#0B152B] text-[#FAF6EE] border border-[#EA580C]/45 p-6 sm:p-10 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-[#EA580C]/20 border border-[#EA580C]/50 flex items-center justify-center shrink-0">
                <Smartphone className="w-7 h-7 text-[#FB923C]" />
              </div>
              <div>
                <span className="inline-block text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-[#EA580C] text-white">
                  تثبيت مباشر وتحديث أوتوماتيك
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">
                  تطبيق منظومة الشمساوية على موبايلك
                </h1>
              </div>
            </div>
            <div className="shrink-0 hidden sm:block">
              <AlShamsBrandLogo size="sm" isDark={true} />
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-200 leading-8 font-semibold">
            ثبّت «الشمساوية» بأيقونة مستقلة على شاشة موبايلك بضغطة واحدة — بيشتغل كبرنامج مستقل على الجهاز، بيبعتلك إشعارات الأوردرات بصوت قوي واهتزاز في الخلفية، وأي تحديث جديد بنعمله بينزل عندك أوتوماتيك من غير ما تمسحه أو تعيد تحميله!
          </p>

          {/* Direct Native Install Control */}
          <div className="rounded-2xl bg-white/5 border border-white/15 p-4 sm:p-5 space-y-4">
            {isStandalone ? (
              <div className="flex items-center gap-3 text-emerald-300 font-black text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>التطبيق مثبت فعلياً على موبايلك الآن وشغّال بآخر تحديث تلقائي!</span>
              </div>
            ) : (
              <PWAInstallButton variant="card" showWhenInstalled={true} />
            )}

            {/* Clear 2-Step Fallback Guide for Android Chrome & iOS Safari */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="rounded-xl bg-[#132240] border border-white/10 p-3.5 space-y-1.5">
                <p className="font-black text-[#FB923C] flex items-center gap-1.5">
                  <Download className="w-4 h-4" />
                  <span>على أندرويد (Google Chrome)</span>
                </p>
                <p className="text-slate-200 leading-6 font-medium">
                  1) افتح الرابط ده في متصفح <strong>Chrome</strong>.<br />
                  2) اضغط زر التثبيت بالأعلى، أو افتح القائمة (⋮) أعلى الشاشة واختار <strong>«تثبيت التطبيق / Install app»</strong> — بينزل كـ تطبيق أندرويد مستقل بأيقونة وإشعارات خلفية كاملة.
                </p>
              </div>

              <div className="rounded-xl bg-[#132240] border border-white/10 p-3.5 space-y-1.5">
                <p className="font-black text-[#FB923C] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>على آيفون (Safari)</span>
                </p>
                <p className="text-slate-200 leading-6 font-medium">
                  1) افتح الرابط في متصفح <strong>Safari</strong>.<br />
                  2) اضغط زر المشاركة (⬆️) بالأسفل ثم اختار <strong>«إضافة إلى الشاشة الرئيسية / Add to Home Screen»</strong> ليظهر كتطبيق مستقل وتصل إشعارات الخلفية فوراً.
                </p>
              </div>
            </div>
          </div>

          {/* Shareable Link Box for Eng. Hossam to send to anyone */}
          <div className="rounded-2xl bg-[#132240] border border-[#EA580C]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-black text-[#FB923C]">ابعت رابط التثبيت المباشر لأي فنان أو مورد أو عميل:</p>
              <p className="text-xs text-slate-200 font-mono truncate mt-1" dir="ltr">
                {installUrl}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'تم النسخ ✓' : 'نسخ الرابط'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareLink}
                className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        </section>

        {/* Key Benefits */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#DFD2BA] dark:border-[#243963] p-5 space-y-2">
            <RefreshCw className="w-6 h-6 text-[#EA580C]" />
            <h2 className="text-sm font-black text-[#0B152B] dark:text-white">تحديث تلقائي 100%</h2>
            <p className="text-xs text-[#111827] dark:text-slate-300 leading-6 font-semibold">
              أي ميزة أو تحسين جديد نرفعه على المنظومة بيشتغل أوتوماتيك على موبايلات كل المستخدمين بدون إعادة تحميل.
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#DFD2BA] dark:border-[#243963] p-5 space-y-2">
            <BellRing className="w-6 h-6 text-[#EA580C]" />
            <h2 className="text-sm font-black text-[#0B152B] dark:text-white">إشعارات أوردرات في الخلفية</h2>
            <p className="text-xs text-[#111827] dark:text-slate-300 leading-6 font-semibold">
              تنبيهات فورية بصوت قوي واهتزاز لأصحاب المتاجر والورش حتى لو الشاشة مقفولة.
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#DFD2BA] dark:border-[#243963] p-5 space-y-2">
            <WifiOff className="w-6 h-6 text-[#EA580C]" />
            <h2 className="text-sm font-black text-[#0B152B] dark:text-white">سرعة وخفة وأوفلاين</h2>
            <p className="text-xs text-[#111827] dark:text-slate-300 leading-6 font-semibold">
              حجم خفيف جداً على الموبايل وبيحفظ شغلك ومبيعاتك حتى لو النت فصل ويرفعهم تلقائياً أول ما يرجع.
            </p>
          </div>
        </section>

        {/* Bottom Back CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B152B] hover:bg-[#162749] text-white text-xs font-black transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للصفحة الرئيسية</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs font-bold text-[#334155] dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
            <span>{isIos ? 'متوافق مع iOS Safari' : 'متوافق مع Android Chrome WebAPK و Google Play TWA'}</span>
          </div>
        </div>
      </main>

      <ShamousaLandingWidget
        activeFilter={null}
        onApplyFilter={() => {}}
        onNavigateAction={(action) => {
          if (action === 'register_supplier') onJoinSupplier();
          else if (action === 'open_marketplace') onOpenMarket();
          else if (action === 'open_suppliers_market') onOpenSuppliersMarket();
          else if (action === 'open_login') onOpenLogin();
          else onJoinFamily();
        }}
        onNavigateFunnelPath={onOpenFunnelPath}
      />
    </div>
  );
};
