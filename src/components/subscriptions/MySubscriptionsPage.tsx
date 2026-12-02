import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Calculator,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Coins,
  Copy,
  Crown,
  Gift,
  Layers,
  Lock,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  Truck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FalconMascotAvatar, ShamousaMascotAvatar } from '../brand/BrandAssets';
import { UserProfile } from '../../types';
import {
  ALL_AI_ASSISTANT_CHOICES,
  ALL_PACKAGE_IDS,
  AiAssistantChoice,
  SubscriptionPackageId,
  getEffectiveAiAssistantChoices,
  saveUserSubscription,
  syncUserSubscriptionAndData,
  useSubscriptionPackagesConfig,
  useUserSubscription,
} from '../../types/subscriptions';
import { WORLD_STOREFRONT_THEMES_LIST } from '../../lib/storefrontThemes';
import { playButtonClickSound, playSuccessSound } from '../../lib/sounds';
import {
  calculatePackagesWalletRedemption,
  getAccountWalletsLocal,
  loadLoyaltyConfig,
  pointsToEgp,
  syncPublicLoyaltyFromServer,
} from '../../services/loyaltyWalletsService';
import {
  ReferralTrack,
  buildReferralShareUrl,
  buildReferralWhatsAppText,
  calculateMilestoneProgress,
  ensureReferralProfileLocal,
  fetchMyReferralProfileFromServer,
  getReferralTrackLabelAr,
  getWelcomePointsForTrack,
} from '../../services/referralSystemService';
import {
  buildPackageFunnelUrl,
  buildStandaloneFunnelUrl,
  StandaloneFunnelKey,
} from '../../data/packageFunnels';
import { supabase } from '../../lib/supabase';
import {
  fetchMemberPersonalProfile,
  getCachedMemberPersonalProfile,
} from '../../db/memberProfileService';

interface MySubscriptionsPageProps {
  profile: UserProfile;
  onGoBack?: () => void;
  onGoHome?: () => void;
  onSaved?: (activeIds: SubscriptionPackageId[]) => void;
}

export const MySubscriptionsPage: React.FC<MySubscriptionsPageProps> = ({
  profile,
  onGoBack,
  onGoHome,
  onSaved,
}) => {
  const userId = profile.workshopId || profile.id || profile.email || '';
  const isSupplier = (profile as any)?.accountRole === 'supplier';
  const currentSub = useUserSubscription(profile);
  const packages = useSubscriptionPackagesConfig();
  const themesCount = WORLD_STOREFRONT_THEMES_LIST.length;

  const [selectedIds, setSelectedIds] = useState<SubscriptionPackageId[]>(() =>
    currentSub.activePackageIds.length > 0 ? currentSub.activePackageIds : ['core_free']
  );
  const [aiChoices, setAiChoices] = useState<AiAssistantChoice[]>(() =>
    getEffectiveAiAssistantChoices(currentSub)
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loyaltyCfg, setLoyaltyCfg] = useState(() => loadLoyaltyConfig());
  const [accountWallet, setAccountWallet] = useState(() =>
    getAccountWalletsLocal(profile.workshopId || profile.email || profile.id || 'workshop')
  );
  const [isVerifiedTrainer, setIsVerifiedTrainer] = useState<boolean>(() => {
    if (isSupplier) return false;
    const cached = getCachedMemberPersonalProfile(userId);
    return Boolean(
      (profile as any)?.isCertifiedTrainer ||
        (profile as any)?.accountRole === 'trainer' ||
        cached?.profile?.trainerVerified
    );
  });
  const memberTrack: ReferralTrack = isSupplier
    ? 'supplier'
    : isVerifiedTrainer
    ? 'trainer'
    : 'artisan';
  const [referralProfile, setReferralProfile] = useState(() =>
    ensureReferralProfileLocal({
      accountId: profile.workshopId || profile.email || profile.id || 'workshop',
      displayName: profile.brandName || profile.artistName || profile.email || 'عضو الشمساوية',
      track: memberTrack,
    })
  );
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [sharedLinkKey, setSharedLinkKey] = useState<string | null>(null);

  const handleCopyPackageLink = async (
    e: React.MouseEvent,
    key: string,
    url: string
  ) => {
    e.stopPropagation();
    playButtonClickSound();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkKey(key);
      window.setTimeout(() => {
        setCopiedLinkKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {}
  };

  const memberDisplayName =
    profile.brandName || profile.artistName || referralProfile.displayName || 'عضو الشمساوية';

  const handleSharePackageLink = async (
    e: React.MouseEvent,
    key: string,
    title: string,
    url: string
  ) => {
    e.stopPropagation();
    playButtonClickSound();
    setSharedLinkKey(key);
    window.setTimeout(() => {
      setSharedLinkKey((prev) => (prev === key ? null : prev));
    }, 2200);
    const isAbout = key.includes('about');
    const shareText = isAbout
      ? `يشرفني أنا «${memberDisplayName}» من عيلة الشمساوية إنك تنضم معانا ☀️\nتعالَ اتعرّف على حكاية عيلتنا — كلنا في ضهر بعض:\n${url}`
      : `يشرفني أنا «${memberDisplayName}» من عيلة الشمساوية إنك تنضم معانا ☀️\nفي انتظارك تستفيد من ${title} — عيلة كلنا في ضهر بعض:\n${url}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text: shareText, url });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkKey(key);
      window.setTimeout(() => {
        setCopiedLinkKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {}
  };

  useEffect(() => {
    const key = profile.workshopId || profile.email || profile.id || 'workshop';
    const displayName = profile.brandName || profile.artistName || profile.email || 'عضو الشمساوية';
    if (!isSupplier && userId) {
      fetchMemberPersonalProfile(userId)
        .then((mp) => {
          if (mp?.profile?.trainerVerified) setIsVerifiedTrainer(true);
        })
        .catch(() => {});
    }
    syncPublicLoyaltyFromServer().then(({ config }) => setLoyaltyCfg(config));
    supabase.auth.getSession().then(({ data }) => {
      const token = data?.session?.access_token;
      fetchMyReferralProfileFromServer(token, {
        accountId: key,
        displayName,
        track: memberTrack,
      }).then(({ profile: p }) => setReferralProfile(p));
    });
    const onRefresh = () => {
      setLoyaltyCfg(loadLoyaltyConfig());
      setAccountWallet(getAccountWalletsLocal(key));
      setReferralProfile(
        ensureReferralProfileLocal({
          accountId: key,
          displayName,
          track: memberTrack,
        })
      );
    };
    window.addEventListener('alshams_loyalty_config_updated', onRefresh);
    window.addEventListener('alshams_loyalty_wallets_updated', onRefresh);
    window.addEventListener('alshams_referrals_updated', onRefresh);
    return () => {
      window.removeEventListener('alshams_loyalty_config_updated', onRefresh);
      window.removeEventListener('alshams_loyalty_wallets_updated', onRefresh);
      window.removeEventListener('alshams_referrals_updated', onRefresh);
    };
  }, [profile.workshopId, profile.email, profile.id, profile.brandName, profile.artistName, memberTrack]);

  const referralProgress = useMemo(
    () =>
      calculateMilestoneProgress(
        referralProfile.verifiedActivationsCount,
        referralProfile.milestonesPaidCount
      ),
    [referralProfile.verifiedActivationsCount, referralProfile.milestonesPaidCount]
  );

  const handleCopyReferralLink = async () => {
    playButtonClickSound();
    const url = buildReferralShareUrl(referralProfile.code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRefCode(true);
      setTimeout(() => setCopiedRefCode(false), 2500);
    } catch {}
  };

  const handleShareReferralWhatsApp = () => {
    playButtonClickSound();
    const text = buildReferralWhatsAppText(referralProfile);
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const togglePkg = (id: SubscriptionPackageId) => {
    if (id === 'core_free') return;
    playButtonClickSound();
    if (id === 'ai_assistants') {
      const currentlyOn = selectedIds.includes('ai_assistants') && aiChoices.length > 0;
      if (currentlyOn) {
        setSelectedIds((prev) => prev.filter((x) => x !== 'ai_assistants'));
        setAiChoices([]);
      } else {
        setSelectedIds((prev) => (prev.includes('ai_assistants') ? prev : [...prev, 'ai_assistants']));
        setAiChoices([...ALL_AI_ASSISTANT_CHOICES]);
      }
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAiAssistant = (choice: AiAssistantChoice) => {
    playButtonClickSound();
    setAiChoices((prev) => {
      const next = prev.includes(choice)
        ? prev.filter((c) => c !== choice)
        : [...prev, choice];
      setSelectedIds((ids) => {
        if (next.length > 0) {
          return ids.includes('ai_assistants') ? ids : [...ids, 'ai_assistants'];
        }
        return ids.filter((x) => x !== 'ai_assistants');
      });
      return next;
    });
  };

  const handleSelectAllFreePromo = () => {
    playSuccessSound();
    setSelectedIds([...ALL_PACKAGE_IDS]);
    setAiChoices([...ALL_AI_ASSISTANT_CHOICES]);
  };

  const handleSave = async () => {
    const saved = saveUserSubscription(userId, {
      activePackageIds: selectedIds,
      aiAssistantChoices: aiChoices,
      hasSelectedPackages: true,
      promoClaimed: true,
      syncStatus: 'syncing',
    });
    playSuccessSound();
    setIsSyncing(true);
    setSavedNotice('جاري حفظ باقاتك ومزامنة وربط بياناتك القديمة مع الأقسام الجديدة تلقائياً...');
    onSaved?.(saved.activePackageIds);

    const res = await syncUserSubscriptionAndData(profile, saved, { forcePull: true });
    setIsSyncing(false);

    if (res.offline) {
      setSavedNotice(
        `تم تفعيل ${saved.activePackageIds.length} باقات محلياً بدون فقدان أي بيانات — وستتم المزامنة مع السحابة تلقائياً فور عودة الإنترنت.`
      );
    } else if (res.cloudSaved && res.dataSynced) {
      setSavedNotice(
        `تم تفعيل ${saved.activePackageIds.length} باقات ومزامنة بياناتك القديمة مع الأقسام الجديدة تلقائياً بالكامل بدون فقدان أي سجل!`
      );
    } else {
      setSavedNotice(
        `تم تفعيل ${saved.activePackageIds.length} باقات على جهازك، ويمكنك الضغط على «مزامنة الباقة الآن» لإعادة المحاولة عند استقرار الاتصال.`
      );
    }
    setTimeout(() => setSavedNotice(null), 6500);
  };

  const handleManualSyncNow = async () => {
    if (isSyncing) return;
    playButtonClickSound();
    setIsSyncing(true);
    setSavedNotice('جاري مزامنة الباقة وتحديث وربط كل بيانات حسابك مع السحابة...');
    const res = await syncUserSubscriptionAndData(profile, currentSub, { forcePull: true });
    setIsSyncing(false);
    if (res.offline) {
      setSavedNotice('أنت حالياً بدون إنترنت — ستتم المزامنة تلقائياً بمجرد عودة الاتصال.');
    } else {
      playSuccessSound();
      setSavedNotice('تمت مزامنة باقاتك وربط كافة بياناتك القديمة والجديدة بنجاح ✓');
    }
    setTimeout(() => setSavedNotice(null), 5000);
  };

  const regularTotalMonthly = useMemo(() => {
    return packages
      .filter((p) => selectedIds.includes(p.id) && !p.isAlwaysFree)
      .reduce((sum, p) => sum + p.monthlyPriceEgp, 0);
  }, [packages, selectedIds]);

  const packagesWalletPreview = useMemo(() => {
    return calculatePackagesWalletRedemption({
      subscriptionTotalEgp: regularTotalMonthly,
      walletPoints: accountWallet.packagesWalletPoints,
      walletType: 'packages_wallet',
      config: loyaltyCfg,
    });
  }, [regularTotalMonthly, accountWallet.packagesWalletPoints, loyaltyCfg]);

  const formattedLastSync = useMemo(() => {
    if (!currentSub.syncedToCloudAt) return null;
    try {
      return new Date(currentSub.syncedToCloudAt).toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [currentSub.syncedToCloudAt]);

  const getPackageIcon = (pkgId: SubscriptionPackageId) => {
    switch (pkgId) {
      case 'core_free':
        return User;
      case 'storefront_catalog':
        return Store;
      case 'production_pricing':
        return Calculator;
      case 'inventory_purchases':
        return Layers;
      case 'finance_crm':
        return Wallet;
      case 'hr_pos_branches':
        return Briefcase;
      case 'ai_assistants':
        return Sparkles;
      default:
        return Layers;
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 overflow-x-clip" dir="rtl">
      {/* 1. Sleek Top Navigation & Cloud Sync Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9] dark:border-[#1E2E52]">
        <div className="flex items-center gap-2.5 min-w-0">
          {onGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              className="w-9 h-9 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C] flex items-center justify-center cursor-pointer shrink-0 transition"
              aria-label="رجوع"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
              <h1 className="text-lg sm:text-xl font-black text-[#0C1427] dark:text-[#F7F3EA] whitespace-nowrap">
                اشتراكاتي
              </h1>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                فصّل باقات {isSupplier ? 'تجارتك ومخازنك' : 'ورشتك ومتجرك'} على قد احتياجك
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualSyncNow}
          disabled={isSyncing}
          title="اضغط لتحديث المزامنة"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5DEC9] dark:border-[#1E2E52] bg-white/80 dark:bg-[#0D162E]/80 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 hover:border-emerald-500/50 transition text-emerald-700 dark:text-emerald-400"
        >
          {isSyncing ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : currentSub.syncStatus === 'pending_offline' ? (
            <CloudOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="font-mono tabular-nums text-[11px]">
            {isSyncing
              ? 'جاري المزامنة...'
              : currentSub.syncStatus === 'pending_offline'
              ? 'مزامنة عند الاتصال'
              : formattedLastSync
              ? `متزامن · ${formattedLastSync}`
              : 'متزامن سحابياً'}
          </span>
        </button>
      </div>

      {/* 2. Executive Tailor-Your-Plan Summary Banner */}
      <div className="rounded-2xl border border-[#E2D9C8] dark:border-[#1F325C] bg-white dark:bg-[#0D162E] p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#C2410C] dark:text-[#FBBF24]">
              <Sliders className="w-4 h-4 shrink-0" />
              <span>اشتراكك بمزاجك</span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">عرض الإطلاق: كل الباقات 0 ج.م لفترة محدودة</span>
            </div>
            <h2 className="text-base sm:text-xl font-black text-[#0C1427] dark:text-[#F7F3EA] leading-snug">
              افتح بس اللي تحتاجه في {isSupplier ? 'لوحة المورد' : 'ورشتك'} — وبدّل في أي وقت من غير ما تضيع بياناتك
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              الباقة الأساسية شاملة «صفحتي الشخصية» مجانية للأبد، وكل باقي الباقات (بما فيها الـ {themesCount} سمة متجر) متاحة مجاناً الآن.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center divide-x divide-x-reverse divide-[#E5DEC9] dark:divide-[#1E2E52] rounded-xl border border-[#E5DEC9] dark:border-[#1E2E52] bg-[#FAF7F0] dark:bg-[#091124] px-3 py-2 font-mono tabular-nums">
              <div className="pl-3 text-center">
                <span className="block font-sans text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  المختارة
                </span>
                <span className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  {selectedIds.length} / {packages.length}
                </span>
              </div>
              <div className="pr-3 text-center">
                <span className="block font-sans text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  التكلفة الآن
                </span>
                <div className="flex items-baseline justify-center gap-1.5">
                  <span className="text-sm sm:text-base font-black text-emerald-700 dark:text-emerald-400">
                    0 ج.م
                  </span>
                  {regularTotalMonthly > 0 && (
                    <span className="text-[11px] line-through text-[#94A3B8]">
                      {regularTotalMonthly.toLocaleString('ar-EG')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSelectAllFreePromo}
              className="px-3.5 py-2.5 rounded-xl border border-[#0C1427] dark:border-[#FBBF24]/40 bg-[#0C1427] dark:bg-[#16254A] hover:opacity-90 text-[#FBBF24] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>تفعيل الكل مجاناً</span>
            </button>
          </div>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-600/10 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 text-xs font-black flex items-center gap-2.5">
          {isSyncing ? (
            <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{savedNotice}</span>
        </div>
      )}

      {/* 3. Architectural Packages Grid — Clean Single-Elevation SaaS Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {packages.map((pkg) => {
          const isSelected = selectedIds.includes(pkg.id);
          const title = isSupplier && pkg.supplierTitleAr ? pkg.supplierTitleAr : pkg.titleAr;
          const tagline = isSupplier && pkg.supplierTaglineAr ? pkg.supplierTaglineAr : pkg.taglineAr;
          const highlights = isSupplier ? pkg.highlightsSupplier : pkg.highlightsArtisan;
          const PkgIcon = getPackageIcon(pkg.id);

          return (
            <article
              key={pkg.id}
              onClick={() => togglePkg(pkg.id)}
              className={`relative rounded-2xl border overflow-hidden flex flex-col justify-between transition-all duration-200 select-none ${
                pkg.isAlwaysFree ? 'cursor-default' : 'cursor-pointer hover:-translate-y-0.5'
              } ${
                isSelected
                  ? 'bg-white dark:bg-[#0F1B38] border-[#EA580C]/80 dark:border-[#FBBF24]/70 shadow-[0_12px_28px_-14px_rgba(234,88,12,0.28)] dark:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.65)]'
                  : 'bg-[#FBF9F4] dark:bg-[#0B1328] border-[#E2D9C8] dark:border-[#1E2E52] hover:border-[#EA580C]/50 dark:hover:border-[#FBBF24]/50'
              }`}
            >
              {/* Subtle Top Active Hairline */}
              <div
                className={`h-1 w-full transition-colors ${
                  pkg.isAlwaysFree
                    ? 'bg-emerald-500/80'
                    : isSelected
                    ? 'bg-gradient-to-l from-[#EA580C] to-[#F59E0B]'
                    : 'bg-transparent'
                }`}
              />

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  {/* Card Header: Icon + Metadata + Sleek Toggle Switch */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          pkg.isAlwaysFree
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                            : isSelected
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-[#F1EAE0] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8]'
                        }`}
                      >
                        <PkgIcon className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                          <span>{pkg.order === 0 ? 'الباقة الأساسية' : `الباقة ${pkg.order}`}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              pkg.isAlwaysFree
                                ? 'text-emerald-700 dark:text-emerald-400 font-black'
                                : 'text-[#C2410C] dark:text-[#FBBF24] font-black'
                            }
                          >
                            {pkg.isAlwaysFree ? 'مجانية للأبد' : 'مجاناً لفترة محدودة'}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA] leading-snug">
                          {title}
                        </h3>
                      </div>
                    </div>

                    {/* Sleek Toggle Control */}
                    <button
                      type="button"
                      disabled={pkg.isAlwaysFree}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePkg(pkg.id);
                      }}
                      aria-label={isSelected ? 'إلغاء الباقة' : 'تفعيل الباقة'}
                      className={`shrink-0 transition ${
                        pkg.isAlwaysFree
                          ? 'w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 flex items-center justify-center'
                          : `relative w-12 h-7 rounded-full p-1 flex items-center cursor-pointer ${
                              isSelected
                                ? 'bg-[#EA580C] justify-start'
                                : 'bg-[#D6CFC2] dark:bg-[#22355E] justify-end'
                            }`
                      }`}
                    >
                      {pkg.isAlwaysFree ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs flex items-center justify-center">
                          {isSelected && <Check className="w-3 h-3 text-[#EA580C]" />}
                        </span>
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {tagline}
                  </p>

                  {/* Flexible AI Assistant Sub-Chooser with Crisp Avatars */}
                  {pkg.id === 'ai_assistants' && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-xl border border-[#E5DEC9] dark:border-[#1E2E52] bg-[#FAF7F0] dark:bg-[#091124] p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-black text-[#0C1427] dark:text-[#F7F3EA]">
                          اختار المساعد اللي يناسبك (واحد أو الاثنين):
                        </span>
                        <span className="font-bold text-[#C2410C] dark:text-[#FBBF24]">اختيار مرن</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            {
                              key: 'shamousa' as AiAssistantChoice,
                              title: 'شموسة مديرة أعمالك',
                              sub: 'متابعة يومية وتجهيز منتجاتك ومراجعة شغلك على قد باقاتك',
                              avatar: <ShamousaMascotAvatar size="xs" statusDot={false} />,
                            },
                            {
                              key: 'falcon' as AiAssistantChoice,
                              title: 'صقر المستشار الهندسي',
                              sub: 'رؤية ذكية بالصور، دراسة سوق، واستشارات فنية وهندسية',
                              avatar: <FalconMascotAvatar size="xs" statusDot={false} />,
                            },
                          ]
                        ).map((item) => {
                          const subChecked = aiChoices.includes(item.key);
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => toggleAiAssistant(item.key)}
                              className={`text-right p-2.5 rounded-xl border flex items-start gap-2.5 transition cursor-pointer ${
                                subChecked
                                  ? 'bg-white dark:bg-[#132040] border-[#EA580C] dark:border-[#FBBF24] shadow-2xs'
                                  : 'bg-transparent border-[#D4CCBC] dark:border-[#22355E] opacity-75 hover:opacity-100'
                              }`}
                            >
                              <div className="shrink-0 mt-0.5">{item.avatar}</div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                                    {item.title}
                                  </span>
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                      subChecked
                                        ? 'bg-[#EA580C] text-white'
                                        : 'border border-[#94A3B8] text-transparent'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" />
                                  </span>
                                </div>
                                <span className="block text-[10px] text-[#475569] dark:text-[#94A3B8] leading-snug">
                                  {item.sub}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Clean Feature List */}
                  <ul className="space-y-2 pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E]">
                    {highlights.map((h, i) => (
                      <li
                        key={i}
                        className="text-xs text-[#1E293B] dark:text-[#E2E8F0] flex items-start gap-2 leading-relaxed"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Crisp Pricing & Status Footer */}
                <div className="pt-3.5 border-t border-[#ECE6D9] dark:border-[#1B2B4E] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono tabular-nums">
                      {pkg.isAlwaysFree ? (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">0 ج.م</span>
                          <span className="font-sans text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                            / للأبد
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-black text-[#C2410C] dark:text-[#FBBF24]">0 ج.م الآن</span>
                          <span className="text-[11px] line-through text-[#94A3B8]">
                            {pkg.monthlyPriceEgp} ج.م/شهر
                          </span>
                        </div>
                      )}
                    </div>

                    <span
                      className={`px-3 py-1 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 transition ${
                        pkg.isAlwaysFree
                          ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                          : isSelected
                          ? 'bg-[#EA580C]/12 text-[#C2410C] dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {pkg.isAlwaysFree
                        ? 'مفعّلة دائماً'
                        : pkg.id === 'ai_assistants' && isSelected
                        ? aiChoices.length === 2
                          ? 'شموسة + صقر ✓'
                          : aiChoices[0] === 'shamousa'
                          ? 'شموسة فقط ✓'
                          : 'صقر فقط ✓'
                        : isSelected
                        ? 'مفعّلة في اشتراكك ✓'
                        : '+ اضغط للتفعيل'}
                    </span>
                  </div>

                  {/* Per-Package Share & Copy Bar with Member Referral Code */}
                  {(() => {
                    const pkgLink = buildPackageFunnelUrl(
                      isSupplier ? 'supplier' : 'artisan',
                      pkg.id,
                      referralProfile.code,
                      undefined,
                      memberDisplayName
                    );
                    const linkKey = `pkg_${pkg.id}`;
                    const isCopied = copiedLinkKey === linkKey;
                    const isShared = sharedLinkKey === linkKey;
                    return (
                      <div
                        className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#E6DEC8] dark:border-[#1E2E52]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                          شارك الباقة بكودك واكسب نقاطاً
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => void handleCopyPackageLink(e, linkKey, pkgLink)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-black inline-flex items-center gap-1 transition-all duration-200 active:scale-95 cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                            }`}
                            title="نسخ رابط الباقة بكود الإحالة"
                          >
                            {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => void handleSharePackageLink(e, linkKey, title, pkgLink)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-black inline-flex items-center gap-1 transition-all duration-200 active:scale-95 cursor-pointer ${
                              isShared
                                ? 'bg-[#EA580C] text-white border-[#EA580C]'
                                : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                            }`}
                            title="مشاركة رابط الباقة بكود الإحالة"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>{isShared ? 'جاري...' : 'مشاركة'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Quick Shareable Lead-Magnet Links Bar (Free Calculator, Falcon, Shamousa) with Member Referral Code */}
      <div className="rounded-2xl border border-[#E2D9C8] dark:border-[#1F325C] bg-white dark:bg-[#0D162E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
            روابط دعوة سريعة عالية التحويل (مربوطة بكود إحالتك {referralProfile.code})
          </h3>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            شارك حاسبة التسعير المجانية أو صقر أو شموسة مع أصحابك — وأي تسجيل من الرابط يضيف نقاطاً تلقائياً لمحفظتك.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(
            [
              { key: 'about' as StandaloneFunnelKey, label: 'حكاية عيلتنا (من نحن)' },
              { key: 'free_calculator' as StandaloneFunnelKey, label: 'الحاسبة المجانية' },
              { key: 'falcon' as StandaloneFunnelKey, label: 'رابط صقر AI' },
              { key: 'shamousa' as StandaloneFunnelKey, label: 'رابط شموسة AI' },
            ] as const
          ).map((item) => {
            const url = buildStandaloneFunnelUrl(
              item.key,
              referralProfile.code,
              undefined,
              memberDisplayName
            );
            const k = `quick_${item.key}`;
            const isCopied = copiedLinkKey === k;
            return (
              <button
                key={item.key}
                type="button"
                onClick={(e) => void handleCopyPackageLink(e, k, url)}
                className={`px-3 py-2 rounded-xl border text-xs font-black inline-flex items-center gap-1.5 transition-all duration-200 active:scale-95 cursor-pointer ${
                  isCopied
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                }`}
              >
                {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#EA580C]" />}
                <span>{isCopied ? 'تم النسخ ✓' : item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Balanced 2-Column Utility Row: Packages Wallet + Tri-Track Referral Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {loyaltyCfg.enabled && (
          <div className="lg:col-span-5 rounded-2xl border border-[#E2D9C8] dark:border-[#1F325C] bg-white dark:bg-[#0D162E] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  <Wallet className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
                  <span>
                    محفظة الباقات (
                    {isSupplier ? 'المورّد' : memberTrack === 'trainer' ? 'المدرب المعتمد' : 'الورشة'})
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#C2410C] dark:text-[#FBBF24]">
                  1 نقطة = {loyaltyCfg.pointValueEgp} ج.م
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                رصيد مخصص لتغطية اشتراكات وباقات المنصة فقط — منفصل تماماً عن محفظة التسوق ولا يخصم من أرباح البائعين.
                {packagesWalletPreview.coverageEgp > 0 && regularTotalMonthly > 0
                  ? ` رصيدك يغطّي حتى ${packagesWalletPreview.coverageEgp.toLocaleString('ar-EG')} ج.م من قيمة الباقات المختارة.`
                  : ''}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5DEC9] dark:border-[#1E2E52] bg-[#FAF7F0] dark:bg-[#091124] p-3.5 flex items-center justify-between gap-3 font-mono tabular-nums">
              <div>
                <span className="block font-sans text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  رصيدك الحالي
                </span>
                <span className="text-lg font-black text-[#C2410C] dark:text-[#FBBF24] inline-flex items-center gap-1.5">
                  <Coins className="w-4 h-4" />
                  <span>{accountWallet.packagesWalletPoints.toLocaleString('ar-EG')} نقطة</span>
                </span>
              </div>
              <div className="text-left">
                <span className="block font-sans text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  القيمة المعادلة
                </span>
                <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                  ≈ {pointsToEgp(accountWallet.packagesWalletPoints, loyaltyCfg).toLocaleString('ar-EG')} ج.م
                </span>
              </div>
            </div>
          </div>
        )}

        <div
          className={`${
            loyaltyCfg.enabled ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-2xl border border-[#E2D9C8] dark:border-[#1F325C] bg-white dark:bg-[#0D162E] p-4 sm:p-5 flex flex-col justify-between gap-4`}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
                <h3 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  نظام الدعوات الثلاثي ومكافأة الـ 50 نقطة
                </h3>
              </div>
              <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                مسارك: <strong className="text-[#C2410C] dark:text-[#FBBF24]">{getReferralTrackLabelAr(referralProfile.track)}</strong>
              </span>
            </div>

            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              ادعُ أصحابك بكودك! كل عضو يسجّل بكودك بياخد{' '}
              <strong className="text-[#0C1427] dark:text-[#F7F3EA]">
                +{getWelcomePointsForTrack(referralProfile.track)} نقطة ترحيبية
              </strong>{' '}
              ومع كل <strong className="text-[#EA580C] dark:text-[#FBBF24]">5 تفعيلات حقيقية</strong> بينزلك{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">+50 نقطة تلقائياً</strong> في محفظة الباقات.
            </p>

            {/* 5-Activation Progress Bar */}
            <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#E5DEC9] dark:border-[#1E2E52] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0C1427] dark:text-[#F7F3EA]">
                  التقدم للمكافأة القادمة:{' '}
                  <span className="font-mono tabular-nums font-black text-[#EA580C] dark:text-[#FBBF24]">
                    {referralProgress.currentInCycle} / {referralProgress.targetPerMilestone}
                  </span>
                </span>
                <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                  إجمالي التفعيلات: {referralProfile.verifiedActivationsCount} · مكتسب: +{referralProfile.totalBonusPointsEarned} نقطة
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#E5DEC9] dark:bg-[#132040] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#EA580C] to-[#F59E0B] transition-all duration-300"
                  style={{ width: `${Math.max(referralProgress.percentComplete, referralProgress.currentInCycle > 0 ? 15 : 4)}%` }}
                />
              </div>
            </div>

            {(referralProfile.certifiedTrainerBadge || referralProfile.preferredSuppliers.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-bold">
                {referralProfile.certifiedTrainerBadge && (
                  <span className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                    <Award className="w-3.5 h-3.5" />
                    <span>
                      {referralProfile.certifiedTrainerBadge.labelAr} ({referralProfile.certifiedTrainerBadge.trainerName})
                    </span>
                  </span>
                )}
                {referralProfile.preferredSuppliers.map((sup) => (
                  <span
                    key={sup.supplierAccountId}
                    className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>مورّد مفضّل: {sup.supplierName}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#ECE6D9] dark:border-[#1B2B4E]">
            <div
              className="px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#243968] font-mono font-black text-xs text-[#0C1427] dark:text-[#FBBF24] tracking-wider select-all"
              dir="ltr"
            >
              {referralProfile.code}
            </div>
            <button
              type="button"
              onClick={handleCopyReferralLink}
              className="px-3.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#243968] bg-white dark:bg-[#132040] hover:border-[#EA580C] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              {copiedRefCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[#EA580C]" />}
              <span>{copiedRefCode ? 'تم النسخ ✓' : 'نسخ رابط الدعوة'}</span>
            </button>
            <button
              type="button"
              onClick={handleShareReferralWhatsApp}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>مشاركة واتساب</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. Sleek Docked Save & Sync Action Bar */}
      <div className="sticky bottom-3 z-20 rounded-2xl border border-[#D4CCBC] dark:border-[#243968] bg-white/95 dark:bg-[#0D162E]/95 backdrop-blur-md p-3.5 sm:p-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[#475569] dark:text-[#94A3B8] text-center sm:text-right">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline" />
          <span>
            <strong className="font-black text-[#0C1427] dark:text-[#F7F3EA] font-mono tabular-nums">
              {selectedIds.length} من {packages.length} باقات
            </strong>{' '}
            ·{' '}
            <strong className="font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              0 ج.م الآن
            </strong>{' '}
            · التعديل يحفظ كل بياناتك القديمة ويربطها تلقائياً.
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-[#D4CCBC] dark:border-[#243968] bg-transparent hover:bg-[#FAF7F0] dark:hover:bg-[#132040] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] cursor-pointer transition whitespace-nowrap"
            >
              الرئيسية
            </button>
          )}
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSave}
            className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-65 text-white text-xs sm:text-sm font-black shadow-sm cursor-pointer transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {isSyncing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSyncing ? 'جاري الحفظ والمزامنة...' : 'حفظ ومزامنة باقاتي'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface PackageSelectionOnboardingModalProps {
  profile: UserProfile;
  isOpen: boolean;
  onComplete: (activeIds: SubscriptionPackageId[]) => void;
}

export const PackageSelectionOnboardingModal: React.FC<PackageSelectionOnboardingModalProps> = ({
  profile,
  isOpen,
  onComplete,
}) => {
  const userId = profile.workshopId || profile.id || profile.email || '';
  const isSupplier = (profile as any)?.accountRole === 'supplier';
  const packages = useSubscriptionPackagesConfig();
  const themesCount = WORLD_STOREFRONT_THEMES_LIST.length;

  const [selectedIds, setSelectedIds] = useState<SubscriptionPackageId[]>([...ALL_PACKAGE_IDS]);
  const [aiChoices, setAiChoices] = useState<AiAssistantChoice[]>([...ALL_AI_ASSISTANT_CHOICES]);

  if (!isOpen) return null;

  const togglePkg = (id: SubscriptionPackageId) => {
    if (id === 'core_free') return;
    playButtonClickSound();
    if (id === 'ai_assistants') {
      const currentlyOn = selectedIds.includes('ai_assistants') && aiChoices.length > 0;
      if (currentlyOn) {
        setSelectedIds((prev) => prev.filter((x) => x !== 'ai_assistants'));
        setAiChoices([]);
      } else {
        setSelectedIds((prev) => (prev.includes('ai_assistants') ? prev : [...prev, 'ai_assistants']));
        setAiChoices([...ALL_AI_ASSISTANT_CHOICES]);
      }
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAiAssistant = (choice: AiAssistantChoice) => {
    playButtonClickSound();
    setAiChoices((prev) => {
      const next = prev.includes(choice)
        ? prev.filter((c) => c !== choice)
        : [...prev, choice];
      setSelectedIds((ids) => {
        if (next.length > 0) {
          return ids.includes('ai_assistants') ? ids : [...ids, 'ai_assistants'];
        }
        return ids.filter((x) => x !== 'ai_assistants');
      });
      return next;
    });
  };

  const handleConfirm = (idsToSave: SubscriptionPackageId[], choicesToSave?: AiAssistantChoice[]) => {
    const saved = saveUserSubscription(userId, {
      activePackageIds: idsToSave,
      aiAssistantChoices:
        choicesToSave !== undefined
          ? choicesToSave
          : idsToSave.includes('ai_assistants')
          ? aiChoices
          : [],
      hasSelectedPackages: true,
      promoClaimed: true,
      syncStatus: 'syncing',
    });
    playSuccessSound();
    // مزامنة تلقائية في الخلفية فوراً بدون تعطيل دخول العضو وبدون فقدان أي بيانات سابقة
    syncUserSubscriptionAndData(profile, saved, { forcePull: true }).catch(() => {});
    onComplete(saved.activePackageIds);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#060B18]/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      dir="rtl"
    >
      <div className="w-full max-w-3xl max-h-[92vh] rounded-3xl border border-[#D4CCBC] dark:border-[#22355E] bg-[#FAF7F0] dark:bg-[#0A1124] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Welcome Banner */}
        <div className="p-4 sm:p-6 bg-gradient-to-l from-[#EA580C] to-[#9A3412] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200">
              <Gift className="w-3.5 h-3.5" />
              <span>أهلاً بك من جديد في الشمساوية · عرض الإطلاق مجاناً لفترة محدودة</span>
            </div>
            <h2 className="text-base sm:text-xl font-black">
              اختر الباقات التي تريد ظهورها في {isSupplier ? 'لوحة المورد' : 'ورشتك'} الآن
            </h2>
            <p className="text-xs text-white/90 leading-relaxed">
              رتّبنا المنظومة في باقات واضحة (تبدأ بالأساسية المجانية شاملة «صفحتي الشخصية» + {themesCount} سمة متجر). اختر ما يناسبك — وكلها مجانية بالكامل لفترة محدودة!
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleConfirm([...ALL_PACKAGE_IDS], [...ALL_AI_ASSISTANT_CHOICES])}
            className="p-1.5 rounded-lg bg-black/20 hover:bg-black/35 text-white cursor-pointer shrink-0"
            title="تفعيل الكل والدخول مباشرة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selectable Packages List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {packages.map((pkg) => {
            const checked = selectedIds.includes(pkg.id);
            const title = isSupplier && pkg.supplierTitleAr ? pkg.supplierTitleAr : pkg.titleAr;
            const tagline = isSupplier && pkg.supplierTaglineAr ? pkg.supplierTaglineAr : pkg.taglineAr;

            return (
              <div
                key={pkg.id}
                onClick={() => togglePkg(pkg.id)}
                className={`w-full text-right p-3.5 rounded-2xl border space-y-2.5 transition cursor-pointer ${
                  checked
                    ? 'bg-white dark:bg-[#0F1A36] border-[#EA580C] dark:border-[#FBBF24]'
                    : 'bg-[#F2ECE1]/70 dark:bg-[#0D162E]/60 border-[#D4CCBC] dark:border-[#22355E] opacity-75'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#EA580C] text-white'
                        : 'border border-[#94A3B8] text-transparent'
                    }`}
                  >
                    {pkg.isAlwaysFree ? <User className="w-3.5 h-3.5" /> : <Check className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        {title}
                      </span>
                      <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                        {pkg.isAlwaysFree ? 'مجانية للأبد' : '0 ج.م (مجاناً لفترة محدودة)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                      {tagline}
                    </p>
                  </div>
                </div>

                {pkg.id === 'ai_assistants' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#E5DEC9] dark:border-[#1E2E52]"
                  >
                    {(
                      [
                        { key: 'shamousa' as AiAssistantChoice, label: '☀️ شموسة مديرة أعمالك (فقط أو مع صقر)' },
                        { key: 'falcon' as AiAssistantChoice, label: '🦅 صقر المستشار الهندسي AI' },
                      ]
                    ).map((item) => {
                      const subOn = aiChoices.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleAiAssistant(item.key)}
                          className={`p-2 rounded-xl border text-right flex items-center gap-2 text-xs font-black transition cursor-pointer ${
                            subOn
                              ? 'bg-[#FAF6EE] dark:bg-[#132040] border-[#EA580C] dark:border-[#FBBF24] text-[#0C1427] dark:text-[#F7F3EA]'
                              : 'bg-transparent border-[#D4CCBC] dark:border-[#22355E] text-[#64748B] opacity-75'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                              subOn ? 'bg-[#EA580C] text-white' : 'border border-[#94A3B8] text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#D4CCBC] dark:border-[#22355E] bg-[#F2ECE1] dark:bg-[#0D162E] flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSelectedIds([...ALL_PACKAGE_IDS]);
              setAiChoices([...ALL_AI_ASSISTANT_CHOICES]);
            }}
            className="w-full sm:w-auto px-4 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>تحديد الكل ({packages.length} باقات مجاناً)</span>
          </button>

          <button
            type="button"
            onClick={() => handleConfirm(selectedIds, aiChoices)}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-black shadow-sm cursor-pointer"
          >
            تفعيل باقاتي ({selectedIds.length}) والدخول الآن
          </button>
        </div>
      </div>
    </div>
  );
};
