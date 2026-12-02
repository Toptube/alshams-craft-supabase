import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Coins,
  Copy,
  Gift,
  Rocket,
  X,
} from 'lucide-react';
import { UserProfile } from '../../types';
import {
  claimOnboardingGrandBonus,
  claimOnboardingStepReward,
  evaluateOnboardingCompletion,
  getOnboardingStepsForRole,
  getOnboardingWalletAccountKey,
  loadOnboardingProgress,
  markOnboardingStepManualDone,
  ONBOARDING_GRAND_BONUS_POINTS,
  ONBOARDING_UPDATED_EVENT,
  OnboardingStepDefinition,
  OnboardingStepId,
  saveOnboardingProgress,
} from '../../services/onboardingJourneyService';
import {
  getAccountWalletsLocal,
  loadLoyaltyConfig,
  pointsToEgp,
} from '../../services/loyaltyWalletsService';
import { buildStoreUrl, buildSupplierUrl } from '../../lib/appRoutes';
import { getWorkshopCleanSlug } from '../../utils/slugify';
import { playSuccessSound } from '../../lib/sounds';
import { useUserSubscription } from '../../types/subscriptions';
import { ensureReferralProfileLocal } from '../../services/referralSystemService';
import { buildPackageFunnelUrl } from '../../data/packageFunnels';

export interface SmartOnboardingChecklistProps {
  profile: UserProfile;
  role: 'artisan' | 'supplier';
  productsCount: number;
  materialsCount?: number;
  onStepAction: (stepId: OnboardingStepId) => void;
}

export const SmartOnboardingChecklist: React.FC<SmartOnboardingChecklistProps> = ({
  profile,
  role,
  productsCount,
  materialsCount = 0,
  onStepAction,
}) => {
  const userSub = useUserSubscription(profile);
  const accountKey = useMemo(() => getOnboardingWalletAccountKey(profile), [profile]);
  const steps = useMemo(
    () =>
      getOnboardingStepsForRole(role, {
        activePackageIds: userSub.activePackageIds,
        aiAssistantChoices: userSub.aiAssistantChoices,
        hasSelectedPackages: userSub.hasSelectedPackages,
      }),
    [role, userSub.activePackageIds, userSub.aiAssistantChoices, userSub.hasSelectedPackages]
  );
  const [progress, setProgress] = useState(() => loadOnboardingProgress(accountKey));
  const [walletPoints, setWalletPoints] = useState(
    () => getAccountWalletsLocal(accountKey).packagesWalletPoints
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const loyaltyCfg = useMemo(() => loadLoyaltyConfig(), []);

  useEffect(() => {
    setProgress(loadOnboardingProgress(accountKey));
    setWalletPoints(getAccountWalletsLocal(accountKey).packagesWalletPoints);
  }, [accountKey]);

  useEffect(() => {
    const syncAll = () => {
      setProgress(loadOnboardingProgress(accountKey));
      setWalletPoints(getAccountWalletsLocal(accountKey).packagesWalletPoints);
    };
    window.addEventListener(ONBOARDING_UPDATED_EVENT, syncAll);
    window.addEventListener('alshams_loyalty_wallets_updated', syncAll);
    return () => {
      window.removeEventListener(ONBOARDING_UPDATED_EVENT, syncAll);
      window.removeEventListener('alshams_loyalty_wallets_updated', syncAll);
    };
  }, [accountKey]);

  const completionMap = useMemo(
    () =>
      evaluateOnboardingCompletion({
        profile,
        role,
        productsCount,
        materialsCount,
        progress,
      }),
    [profile, role, productsCount, materialsCount, progress]
  );

  const completedCount = useMemo(
    () => steps.filter((s) => completionMap[s.id]).length,
    [steps, completionMap]
  );

  const totalPossiblePoints = useMemo(
    () =>
      steps.reduce((sum, s) => sum + s.rewardPoints, 0) + ONBOARDING_GRAND_BONUS_POINTS,
    [steps]
  );

  const earnedOnboardingPoints = useMemo(() => {
    const stepPts = steps
      .filter((s) => progress.claimedStepIds.includes(s.id))
      .reduce((sum, s) => sum + s.rewardPoints, 0);
    return stepPts + (progress.grandBonusClaimed ? ONBOARDING_GRAND_BONUS_POINTS : 0);
  }, [steps, progress.claimedStepIds, progress.grandBonusClaimed]);

  const allCompleted = completedCount === steps.length;
  const allRewardsClaimed =
    steps.every((s) => progress.claimedStepIds.includes(s.id)) && progress.grandBonusClaimed;

  const progressPct = Math.round((completedCount / Math.max(1, steps.length)) * 100);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3800);
  };

  const fireSubtleConfetti = () => {
    try {
      confetti({
        particleCount: 42,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#EA580C', '#F59E0B', '#16A34A', '#0C1427'],
      });
    } catch {}
  };

  const handleClaimStep = (step: OnboardingStepDefinition) => {
    const res = claimOnboardingStepReward({ accountId: accountKey, step });
    if (res.claimed) {
      setProgress(res.state);
      setWalletPoints(getAccountWalletsLocal(accountKey).packagesWalletPoints);
      playSuccessSound();
      showToast(
        `تمت إضافة +${res.pointsAwarded} نقطة (بقيمة ${res.egpEquivalent} ج.م) إلى محفظة الباقات`
      );
    }
  };

  const handleClaimGrandBonus = () => {
    let totalAdded = 0;
    for (const st of steps) {
      if (completionMap[st.id] && !progress.claimedStepIds.includes(st.id)) {
        const r = claimOnboardingStepReward({ accountId: accountKey, step: st });
        totalAdded += r.pointsAwarded;
      }
    }
    const grand = claimOnboardingGrandBonus({ accountId: accountKey });
    totalAdded += grand.pointsAwarded;
    setProgress(grand.state);
    setWalletPoints(getAccountWalletsLocal(accountKey).packagesWalletPoints);
    if (totalAdded > 0) {
      playSuccessSound();
      fireSubtleConfetti();
      showToast(
        `مبروك! أُضيفت +${totalAdded} نقطة (${pointsToEgp(totalAdded, loyaltyCfg)} ج.م) إلى محفظة الباقات`
      );
    }
  };

  const handleExecuteStep = async (step: OnboardingStepDefinition) => {
    if (step.actionTarget === 'share_store' || step.actionTarget === 'share_referral') {
      let url = '';
      if (step.actionTarget === 'share_store') {
        const slug = getWorkshopCleanSlug(profile);
        url = role === 'supplier' ? buildSupplierUrl(slug) : buildStoreUrl(slug);
      } else {
        const refProf = ensureReferralProfileLocal({
          accountId: accountKey,
          track: role,
          displayName: profile.brandName || profile.artistName || 'عضو الشمساوية',
        });
        const primaryPkg =
          userSub.activePackageIds.find((id) => id !== 'core_free') || 'core_free';
        const inviterName = profile.brandName || profile.artistName || 'عضو الشمساوية';
        url = buildPackageFunnelUrl(role, primaryPkg, refProf.code, undefined, inviterName);
      }
      try {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2200);
      } catch {}
      const updated = markOnboardingStepManualDone(accountKey, step.id);
      setProgress(updated);
      const claimRes = claimOnboardingStepReward({ accountId: accountKey, step });
      if (claimRes.claimed) {
        setProgress(claimRes.state);
        setWalletPoints(getAccountWalletsLocal(accountKey).packagesWalletPoints);
        playSuccessSound();
        showToast(
          `تم نسخ الرابط وإضافة +${claimRes.pointsAwarded} نقطة لمحفظة الباقات`
        );
      } else {
        showToast('تم نسخ الرابط المباشر بنجاح');
      }
      return;
    }

    // Mark exploratory/non-metric steps done as soon as user opens them so they get rewarded smoothly
    if (
      step.id === 'pricing_or_theme' ||
      step.actionTarget === 'family' ||
      step.actionTarget === 'ai_falcon' ||
      step.actionTarget === 'treasuries' ||
      step.actionTarget === 'hr' ||
      step.actionTarget === 'supplier_pos' ||
      step.actionTarget === 'supplier_finance' ||
      step.actionTarget === 'supplier_warehouse'
    ) {
      markOnboardingStepManualDone(accountKey, step.id);
    }

    // Direct package-aware view dispatch for steps beyond the original 4 default views
    const viewDispatchMap: Partial<Record<typeof step.actionTarget, string>> = {
      materials: 'materials',
      treasuries: 'treasuries',
      hr: 'hr',
      ai_falcon: 'ai_agent',
      family: 'family',
      supplier_finance: 'supplier_finance',
      supplier_pos: 'supplier_pos',
      supplier_warehouse: 'supplier_branches',
    };

    if (step.actionTarget === 'theme_store') {
      window.dispatchEvent(new CustomEvent('alshams_open_theme_store'));
      return;
    }

    const mappedView = viewDispatchMap[step.actionTarget];
    if (mappedView) {
      window.dispatchEvent(new CustomEvent('alshams_open_view', { detail: { view: mappedView } }));
      return;
    }

    onStepAction(step.id);
  };

  const handleToggleCollapse = () => {
    const next = saveOnboardingProgress(accountKey, { collapsed: !progress.collapsed });
    setProgress(next);
  };

  const handleDismiss = () => {
    const next = saveOnboardingProgress(accountKey, { dismissed: true });
    setProgress(next);
  };

  if (progress.dismissed) {
    return null;
  }

  // Once all 4 steps AND the grand bonus are claimed, show a quiet 1-line completion strip with dismiss button
  if (allRewardsClaimed) {
    return (
      <section
        dir="rtl"
        className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-right"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
              أتممت مسار البدء السريع بنجاح وحصلت على {totalPossiblePoints} نقطة في محفظة الباقات
            </p>
            <div className="flex items-center gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8] tabular-nums">
              <span>رصيدك الحالي: {walletPoints} نقطة</span>
              <span aria-hidden="true">·</span>
              <span>تعادل {pointsToEgp(walletPoints, loyaltyCfg)} ج.م لاشتراكاتك</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('alshams_open_view', { detail: { view: 'my_subscriptions' } })
              )
            }
            className="px-3.5 py-2 rounded-xl bg-[#0C1427] dark:bg-[#1A2B54] text-white text-xs font-bold hover:opacity-95 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            فتح محفظة الباقات
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إخفاء الإشعار"
            className="p-2 rounded-xl text-[#64748B] hover:text-[#0C1427] dark:hover:text-white hover:bg-[#EFE9DC] dark:hover:bg-[#132040] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] overflow-hidden text-right"
    >
      {/* Header Row — Single-Elevation Clean Executive Bar */}
      <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EA580C]/10 text-[#EA580C] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
            <Rocket className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA] leading-snug">
              ابدأ في 3 دقائق واكسب {totalPossiblePoints} نقطة في محفظة الباقات
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
              <span className="font-bold text-[#0C1427] dark:text-stone-200">
                {completedCount} من {steps.length} خطوات مكتملة
              </span>
              <span aria-hidden="true">·</span>
              <span>المستلم حتى الآن: {earnedOnboardingPoints} نقطة</span>
              <span aria-hidden="true">·</span>
              <span>
                قيمة المكافأة الكاملة: {pointsToEgp(totalPossiblePoints, loyaltyCfg)} ج.م خصم اشتراكات
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('alshams_open_view', { detail: { view: 'my_subscriptions' } })
              )
            }
            className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C] transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <Coins className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>محفظتك: {walletPoints} نقطة</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-expanded={!progress.collapsed}
            className="p-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#94A3B8] hover:text-[#0C1427] dark:hover:text-white transition cursor-pointer"
            title={progress.collapsed ? 'إظهار خطوات البدء' : 'طي القائمة'}
          >
            {progress.collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#0C1427] dark:hover:text-white hover:bg-[#EFE9DC] dark:hover:bg-[#132040] transition cursor-pointer"
            title="إخفاء مسار البدء السريع"
            aria-label="إخفاء مسار البدء السريع"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hairline Progress Track */}
      <div className="h-1 w-full bg-[#EFE9DC] dark:bg-[#132040]">
        <div
          className="h-full bg-[#EA580C] transition-all duration-300"
          style={{ width: `${Math.max(4, progressPct)}%` }}
        />
      </div>

      {/* Inline Toast Feedback */}
      {toastMessage && (
        <div className="px-4 sm:px-6 py-2.5 bg-emerald-600/10 dark:bg-emerald-500/15 border-b border-emerald-600/20 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Checklist Rows (Clean Hairline Dividers — Zero Nested Cards) */}
      {!progress.collapsed && (
        <div className="divide-y divide-[#E6DEC8] dark:divide-[#1C2C52]">
          {steps.map((step) => {
            const isDone = completionMap[step.id];
            const isClaimed = progress.claimedStepIds.includes(step.id);

            return (
              <div
                key={step.id}
                className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F3EA]/65 dark:hover:bg-[#132040]/55 transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black tabular-nums shrink-0 mt-0.5 sm:mt-0 border ${
                      isDone
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[#F7F3EA] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : step.order}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className={`text-xs sm:text-sm font-black ${
                          isClaimed
                            ? 'text-[#64748B] dark:text-[#94A3B8] line-through'
                            : 'text-[#0C1427] dark:text-[#F7F3EA]'
                        }`}
                      >
                        {step.titleAr}
                      </span>
                      <span className="text-[11px] font-bold text-[#EA580C] dark:text-[#FBBF24] tabular-nums">
                        +{step.rewardPoints} نقطة
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8] text-[11px]">
                        ·
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {step.durationLabel}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                      {step.subtitleAr}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {isClaimed ? (
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      <span>تم استلام النقاط</span>
                    </span>
                  ) : isDone ? (
                    <button
                      type="button"
                      onClick={() => handleClaimStep(step)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>استلام +{step.rewardPoints} نقطة</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleExecuteStep(step)}
                      className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {step.id === 'share_store' ? (
                        copiedShare ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      ) : null}
                      <span>{step.id === 'share_store' && copiedShare ? 'تم النسخ' : step.ctaLabel}</span>
                      {step.id !== 'share_store' && <ChevronLeft className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Grand Bonus Footer Row */}
          <div className="px-4 sm:px-6 py-3.5 bg-[#F7F3EA]/70 dark:bg-[#091022] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Gift className="w-4 h-4 text-[#EA580C] shrink-0" />
              <div className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                <span className="font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  مكافأة إتمام الـ 4 خطوات: +{ONBOARDING_GRAND_BONUS_POINTS} نقطة إضافية
                </span>
                <span className="mx-1.5 text-[#94A3B8]" aria-hidden="true">
                  ·
                </span>
                <span>تُضاف فوراً لمحفظة الباقات لتغطية اشتراكاتك</span>
              </div>
            </div>

            {allCompleted && !progress.grandBonusClaimed ? (
              <button
                type="button"
                onClick={handleClaimGrandBonus}
                className="px-4 py-2 rounded-xl bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] text-xs font-black inline-flex items-center gap-1.5 hover:opacity-95 transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>استلام مكافأة الإتمام (+{ONBOARDING_GRAND_BONUS_POINTS} نقطة)</span>
              </button>
            ) : (
              <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap tabular-nums">
                متبقي {Math.max(0, steps.length - completedCount)} خطوة لفتح المكافأة الكبرى
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
