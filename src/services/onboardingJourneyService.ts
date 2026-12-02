// ==============================================================================
// مسار الترحيب الذكي لأول 3 دقائق (Package-Aware Smart 3-Minute Onboarding Journey)
// يتكيّف تلقائياً مع الباقات المفعّلة للعضو فقط ويدخل النقاط مباشرة في محفظة الباقات
// ==============================================================================

import { UserProfile } from '../types';
import {
  AiAssistantChoice,
  SubscriptionPackageId,
} from '../types/subscriptions';
import {
  loadLoyaltyConfig,
  mutateAccountWalletLocal,
  pointsToEgp,
} from './loyaltyWalletsService';

export type OnboardingStepId =
  | 'profile_identity'
  | 'first_product'
  | 'pricing_or_theme'
  | 'share_store';

export type OnboardingActionTarget =
  | 'profile'
  | 'direct_product'
  | 'calculator'
  | 'theme_store'
  | 'materials'
  | 'treasuries'
  | 'hr'
  | 'ai_falcon'
  | 'family'
  | 'share_store'
  | 'share_referral'
  | 'supplier_store'
  | 'supplier_catalog'
  | 'supplier_finance'
  | 'supplier_pos'
  | 'supplier_warehouse';

export interface OnboardingStepDefinition {
  id: OnboardingStepId;
  order: number;
  titleAr: string;
  subtitleAr: string;
  durationLabel: string;
  rewardPoints: number;
  ctaLabel: string;
  actionTarget: OnboardingActionTarget;
}

export interface OnboardingProgressState {
  claimedStepIds: OnboardingStepId[];
  manualDoneStepIds: OnboardingStepId[];
  grandBonusClaimed: boolean;
  collapsed: boolean;
  dismissed: boolean;
  updatedAt: string;
}

export const ONBOARDING_GRAND_BONUS_POINTS = 30;
export const ONBOARDING_UPDATED_EVENT = 'alshams_onboarding_journey_updated';

export function getOnboardingWalletAccountKey(profile: UserProfile): string {
  return (profile.workshopId || profile.email || profile.id || 'workshop').trim().toLowerCase();
}

function storageKey(accountId: string): string {
  return `alshams_onboarding_journey_v1_${accountId || 'guest'}`;
}

export function getOnboardingStepsForRole(
  role: 'artisan' | 'supplier',
  subscription?: {
    activePackageIds?: SubscriptionPackageId[];
    aiAssistantChoices?: AiAssistantChoice[];
    hasSelectedPackages?: boolean;
  }
): OnboardingStepDefinition[] {
  const hasSelected = Boolean(subscription?.hasSelectedPackages);
  const activeSet = new Set<SubscriptionPackageId>(
    hasSelected && Array.isArray(subscription?.activePackageIds)
      ? subscription.activePackageIds
      : [
          'core_free',
          'storefront_catalog',
          'production_pricing',
          'inventory_purchases',
          'finance_crm',
          'hr_pos_branches',
          'ai_assistants',
        ]
  );
  const hasStore = activeSet.has('storefront_catalog');
  const hasPricing = activeSet.has('production_pricing');
  const hasInventory = activeSet.has('inventory_purchases');
  const hasFinance = activeSet.has('finance_crm');
  const hasHrPos = activeSet.has('hr_pos_branches');
  const hasAi = activeSet.has('ai_assistants');
  const aiChoices = subscription?.aiAssistantChoices || [];

  if (role === 'supplier') {
    const step1: OnboardingStepDefinition = {
      id: 'profile_identity',
      order: 1,
      titleAr: hasStore ? 'كمّل هوية متجرك كمورد معتمد' : 'كمّل صفحتك الشخصية كمورد معتمد',
      subtitleAr: 'أضف اسم نشاطك ورقم التواصل والمحافظة ليظهر بثقة أمام الورش.',
      durationLabel: '30 ثانية',
      rewardPoints: 15,
      ctaLabel: hasStore ? 'إعدادات المتجر' : 'صفحتي الشخصية',
      actionTarget: hasStore ? 'supplier_store' : 'profile',
    };

    const step2: OnboardingStepDefinition = hasStore
      ? {
          id: 'first_product',
          order: 2,
          titleAr: 'أضف أول خامة في كتالوجك',
          subtitleAr: 'ارفع صنفك الأول بسعر الجملة والقطاعي ليظهر فوراً في سوق الموردين.',
          durationLabel: '60 ثانية',
          rewardPoints: 20,
          ctaLabel: 'فتح الكتالوج',
          actionTarget: 'supplier_catalog',
        }
      : hasHrPos
      ? {
          id: 'first_product',
          order: 2,
          titleAr: 'افتح شاشة الكاشير POS والفروع',
          subtitleAr: 'تعرّف على شاشة البيع السريع بالباركود وتجهيز فروعك.',
          durationLabel: '45 ثانية',
          rewardPoints: 20,
          ctaLabel: 'فتح كاشير POS',
          actionTarget: 'supplier_pos',
        }
      : hasFinance
      ? {
          id: 'first_product',
          order: 2,
          titleAr: 'راجع خزائنك وماليات التوريد',
          subtitleAr: 'اضبط خزينة الكاش وإنستاباي لمتابعة تحصيلاتك والآجل بوضوح.',
          durationLabel: '45 ثانية',
          rewardPoints: 20,
          ctaLabel: 'الخزائن والمالية',
          actionTarget: 'supplier_finance',
        }
      : hasInventory
      ? {
          id: 'first_product',
          order: 2,
          titleAr: 'افتح المخزن المركزي للأصناف',
          subtitleAr: 'سجّل أرصدة مخزنك بالوحدة الكبرى والصغرى وتابع النواقص.',
          durationLabel: '45 ثانية',
          rewardPoints: 20,
          ctaLabel: 'المخزن المركزي',
          actionTarget: 'supplier_warehouse',
        }
      : hasAi
      ? {
          id: 'first_product',
          order: 2,
          titleAr: 'جرّب مساعدك الذكي في عروض التوريد',
          subtitleAr: 'استخدم صقر أو شموسة لتجهيز أول بوست عرض خامات لمتجرك.',
          durationLabel: '45 ثانية',
          rewardPoints: 20,
          ctaLabel: 'فتح المساعد الذكي',
          actionTarget: 'ai_falcon',
        }
      : {
          id: 'first_product',
          order: 2,
          titleAr: 'تعرّف على مجتمع عيلة الشمساوية',
          subtitleAr: 'انشر تعريفاً بخاماتك وتخصصك وسط مئات الورش والفنانين.',
          durationLabel: '45 ثانية',
          rewardPoints: 20,
          ctaLabel: 'فتح العيلة',
          actionTarget: 'family',
        };

    const step3: OnboardingStepDefinition = hasStore
      ? {
          id: 'pricing_or_theme',
          order: 3,
          titleAr: 'اختار سمة (ثيم) متجرك الإلكتروني',
          subtitleAr: 'استعرض السمات الجاهزة وفعّل الشكل المناسب لهوية علامتك التجارية.',
          durationLabel: '45 ثانية',
          rewardPoints: 15,
          ctaLabel: 'متجر السمات',
          actionTarget: 'theme_store',
        }
      : hasFinance
      ? {
          id: 'pricing_or_theme',
          order: 3,
          titleAr: 'اضبط شاشة عملاء الورش والآجل',
          subtitleAr: 'تابع حسابات الورش وكشف المديونيات من شاشة واحدة.',
          durationLabel: '45 ثانية',
          rewardPoints: 15,
          ctaLabel: 'خزائن ومالية المورد',
          actionTarget: 'supplier_finance',
        }
      : {
          id: 'pricing_or_theme',
          order: 3,
          titleAr: 'ادخل طبلية عيلة الشمساوية',
          subtitleAr: 'تواصل مباشرة مع الورش الحرفية وتعرّف على احتياجات السوق اليومية.',
          durationLabel: '30 ثانية',
          rewardPoints: 15,
          ctaLabel: 'مجتمع العيلة',
          actionTarget: 'family',
        };

    const step4: OnboardingStepDefinition = hasStore
      ? {
          id: 'share_store',
          order: 4,
          titleAr: 'انسخ رابط متجرك وشاركه مع أول ورشة',
          subtitleAr: 'انسخ رابطك المباشر بضغطة واحدة وشاركه على واتساب أو فيسبوك.',
          durationLabel: '15 ثانية',
          rewardPoints: 20,
          ctaLabel: 'نسخ الرابط الآن',
          actionTarget: 'share_store',
        }
      : {
          id: 'share_store',
          order: 4,
          titleAr: 'شارك رابط المنظومة بكود الإحالة الخاص بك',
          subtitleAr: 'انسخ رابط الدعوة وشاركه مع زملائك لربح نقاط إضافية في محفظة الباقات.',
          durationLabel: '15 ثانية',
          rewardPoints: 20,
          ctaLabel: 'نسخ رابط الدعوة',
          actionTarget: 'share_referral',
        };

    return [step1, step2, step3, step4];
  }

  // ── مسار الفنانين والورش (يتكيف بدقة حسب الباقة المفعلة) ──
  const step1: OnboardingStepDefinition = {
    id: 'profile_identity',
    order: 1,
    titleAr: 'كمّل هوية ورشتك وصفحتك الشخصية',
    subtitleAr: 'أضف اسم ورشتك أو شعارك وبيانات التواصل لتظهر باحترافية للعملاء.',
    durationLabel: '30 ثانية',
    rewardPoints: 15,
    ctaLabel: 'صفحتي الشخصية',
    actionTarget: 'profile',
  };

  let step2: OnboardingStepDefinition;
  if (hasStore) {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'أضف أول منتج في الكتالوج أو متجرك',
      subtitleAr: 'ارفع صورة قطعة واحدة وسعرها ليظهر رابطها بصورتها على واتساب وفيسبوك.',
      durationLabel: '60 ثانية',
      rewardPoints: 20,
      ctaLabel: 'إضافة منتج مباشر',
      actionTarget: 'direct_product',
    };
  } else if (hasPricing) {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'احسب تكلفة وسعر أول قطعة في الحاسبة',
      subtitleAr: 'اضبط الخامات والهدر ووقتك في حاسبة التسعير لتضمن صافي ربحك الحقيقي.',
      durationLabel: '60 ثانية',
      rewardPoints: 20,
      ctaLabel: 'فتح الحاسبة',
      actionTarget: 'calculator',
    };
  } else if (hasInventory) {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'سجّل أول خامة في مخزن ورشتك',
      subtitleAr: 'أضف خاماتك الأساسية وأسعارها وحد التنبيه قبل ما تنفد.',
      durationLabel: '60 ثانية',
      rewardPoints: 20,
      ctaLabel: 'فتح خاماتي',
      actionTarget: 'materials',
    };
  } else if (hasFinance) {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'افتح درج الورشة والخزائن المتعددة',
      subtitleAr: 'اضبط خزينة الكاش وإنستاباي لمتابعة كل جنيه بيدخل ويخرج.',
      durationLabel: '45 ثانية',
      rewardPoints: 20,
      ctaLabel: 'درج الورشة والخزائن',
      actionTarget: 'treasuries',
    };
  } else if (hasHrPos) {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'أضف أول فرد في فريق العمل',
      subtitleAr: 'سجّل بيانات الصنايعية والمساعدين واليوميات والسلف بسهولة.',
      durationLabel: '45 ثانية',
      rewardPoints: 20,
      ctaLabel: 'فريق العمل والأجور',
      actionTarget: 'hr',
    };
  } else if (hasAi) {
    const wantsFalcon = aiChoices.length === 0 || aiChoices.includes('falcon');
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: wantsFalcon ? 'صمّم أول بوست إعلاني مع صقر AI' : 'ابدأ أول محادثة مع شموسة مديرة أعمالك',
      subtitleAr: wantsFalcon
        ? 'جرّب أداة «صمّم لي بوست» أو تحليل صور المنتجات مع صقر في ثواني.'
        : 'اسأل شموسة عن خطة تنظيم ورشتك واستفد من توجيهها الذكي.',
      durationLabel: '45 ثانية',
      rewardPoints: 20,
      ctaLabel: wantsFalcon ? 'فتح صقر AI' : 'تحدث مع شموسة',
      actionTarget: 'ai_falcon',
    };
  } else {
    step2 = {
      id: 'first_product',
      order: 2,
      titleAr: 'شارك أول عمل لك في عيلة الشمساوية',
      subtitleAr: 'عرّف نفسك وحرفتك وسط فنانين وموردين الشمساوية وابنِ شبكة علاقاتك.',
      durationLabel: '45 ثانية',
      rewardPoints: 20,
      ctaLabel: 'طبلية العيلة',
      actionTarget: 'family',
    };
  }

  let step3: OnboardingStepDefinition;
  if (hasPricing && hasStore) {
    step3 = {
      id: 'pricing_or_theme',
      order: 3,
      titleAr: 'احسب تكلفة أول قطعة أو اختار سمة متجرك',
      subtitleAr: 'اضبط تسعيرك بدقة في الحاسبة أو استعرض السمات العالمية لمتجرك.',
      durationLabel: '60 ثانية',
      rewardPoints: 15,
      ctaLabel: 'حاسبة التسعير',
      actionTarget: 'calculator',
    };
  } else if (hasStore) {
    step3 = {
      id: 'pricing_or_theme',
      order: 3,
      titleAr: 'اختار سمة (ثيم) متجرك الإلكتروني',
      subtitleAr: 'اختار من 74 سمة عالمية جاهزة تبرز جمال شغلك اليدوي فوراً.',
      durationLabel: '45 ثانية',
      rewardPoints: 15,
      ctaLabel: 'متجر السمات',
      actionTarget: 'theme_store',
    };
  } else if (hasPricing) {
    step3 = {
      id: 'pricing_or_theme',
      order: 3,
      titleAr: 'راجع خطوات «نبدأ ورشتنا» وترتيب التسعير',
      subtitleAr: 'طبّق خطوات تنظيم الإنتاج واحفظ وصفاتك في الأرشيف.',
      durationLabel: '45 ثانية',
      rewardPoints: 15,
      ctaLabel: 'حاسبة التسعير',
      actionTarget: 'calculator',
    };
  } else if (hasInventory) {
    step3 = {
      id: 'pricing_or_theme',
      order: 3,
      titleAr: 'تصفّح خاماتك واضبط رصيد المخزن',
      subtitleAr: 'تأكد من أسعار خاماتك لتجنب أي نقص مفاجئ أثناء التنفيذ.',
      durationLabel: '45 ثانية',
      rewardPoints: 15,
      ctaLabel: 'مخزن الخامات',
      actionTarget: 'materials',
    };
  } else {
    step3 = {
      id: 'pricing_or_theme',
      order: 3,
      titleAr: 'تواصل مع فنانين وموردين في «العيلة»',
      subtitleAr: 'تبادل الخبرات والنصائح مع أعضاء الشمساوية في نفس حرفتك.',
      durationLabel: '30 ثانية',
      rewardPoints: 15,
      ctaLabel: 'فتح طبلية العيلة',
      actionTarget: 'family',
    };
  }

  const step4: OnboardingStepDefinition = hasStore
    ? {
        id: 'share_store',
        order: 4,
        titleAr: 'انسخ رابط متجرك وابدأ أول مشاركة',
        subtitleAr: 'انسخ رابط متجرك المباشر بضغطة واحدة وشاركه مع عملائك الآن.',
        durationLabel: '15 ثانية',
        rewardPoints: 20,
        ctaLabel: 'نسخ رابط المتجر',
        actionTarget: 'share_store',
      }
    : {
        id: 'share_store',
        order: 4,
        titleAr: 'شارك رابط باقتك بكود الإحالة واكسب نقاط',
        subtitleAr: 'انسخ رابطك المميز وشاركه مع فنانين أصحابك لجمع نقاط إضافية لمحفظتك.',
        durationLabel: '15 ثانية',
        rewardPoints: 20,
        ctaLabel: 'نسخ رابط الدعوة',
        actionTarget: 'share_referral',
      };

  return [step1, step2, step3, step4];
}

export function loadOnboardingProgress(accountId: string): OnboardingProgressState {
  const fallback: OnboardingProgressState = {
    claimedStepIds: [],
    manualDoneStepIds: [],
    grandBonusClaimed: false,
    collapsed: false,
    dismissed: false,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(storageKey(accountId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OnboardingProgressState>;
    return {
      claimedStepIds: Array.isArray(parsed.claimedStepIds) ? parsed.claimedStepIds : [],
      manualDoneStepIds: Array.isArray(parsed.manualDoneStepIds) ? parsed.manualDoneStepIds : [],
      grandBonusClaimed: Boolean(parsed.grandBonusClaimed),
      collapsed: Boolean(parsed.collapsed),
      dismissed: Boolean(parsed.dismissed),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return fallback;
  }
}

export function saveOnboardingProgress(
  accountId: string,
  next: Partial<OnboardingProgressState>
): OnboardingProgressState {
  const prev = loadOnboardingProgress(accountId);
  const merged: OnboardingProgressState = {
    ...prev,
    ...next,
    claimedStepIds: Array.from(new Set(next.claimedStepIds ?? prev.claimedStepIds)),
    manualDoneStepIds: Array.from(new Set(next.manualDoneStepIds ?? prev.manualDoneStepIds)),
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey(accountId), JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent(ONBOARDING_UPDATED_EVENT, { detail: { accountId, state: merged } }));
    } catch {}
  }
  return merged;
}

export function markOnboardingStepManualDone(
  accountId: string,
  stepId: OnboardingStepId
): OnboardingProgressState {
  const prev = loadOnboardingProgress(accountId);
  if (prev.manualDoneStepIds.includes(stepId)) return prev;
  return saveOnboardingProgress(accountId, {
    manualDoneStepIds: [...prev.manualDoneStepIds, stepId],
  });
}

export function evaluateOnboardingCompletion(input: {
  profile: UserProfile;
  role: 'artisan' | 'supplier';
  productsCount: number;
  materialsCount?: number;
  progress: OnboardingProgressState;
}): Record<OnboardingStepId, boolean> {
  const { profile, role, productsCount, materialsCount = 0, progress } = input;
  const brandClean = (profile.brandName || profile.artistName || '').trim();
  const isDefaultBrand =
    !brandClean ||
    brandClean === 'الشمساوية هاند ميد' ||
    brandClean === 'ورشة الشمساوية' ||
    brandClean === 'فنان الشمساوية' ||
    brandClean.length < 2;

  const phoneClean = (profile.phoneNumber || (profile as any)?.phone || '').replace(/\s+/g, '').trim();
  const hasRealPhone = phoneClean.length >= 9 && phoneClean !== '01000000000' && phoneClean !== '00000000000';
  const hasRealLogo = Boolean(
    (profile.logoUrl &&
      profile.logoUrl !== '/alshams_falcon_emblem.png' &&
      profile.logoUrl !== '/brand_icon_light.png') ||
      profile.logoBase64
  );
  const hasRealGovernorate = Boolean((profile.governorate || '').trim().length >= 2);
  const completedProfileSignals = [hasRealPhone, hasRealLogo, hasRealGovernorate].filter(Boolean).length;

  const manual = new Set<OnboardingStepId>(progress.manualDoneStepIds);
  const claimed = new Set<OnboardingStepId>(progress.claimedStepIds);

  // لا تُحتسب خطوة الملف الشخصي مكتملة إلا عند إكمال بيانات فعلية (اسم غير افتراضي + عنصرين حقيقيين على الأقل أو حفظ فعلي للملف)
  const profileDone =
    (!isDefaultBrand && completedProfileSignals >= 2) ||
    manual.has('profile_identity') ||
    claimed.has('profile_identity');

  // لا تُحتسب خطوة أول منتج إلا بإضافة وحفظ منتج/خامة فعلية (productsCount >= 1)
  const firstProductDone = productsCount >= 1 || claimed.has('first_product');

  // لا تُحتسب خطوة التسعير/السمة إلا بحفظ تسعيرة فعلية في الحاسبة أو اختيار سمة فعلية غير افتراضية
  const savedThemeId = String(
    (profile as any)?.storeConfig?.themeId || (profile as any)?.store_config?.themeId || ''
  ).trim();
  const hasCustomTheme = Boolean(savedThemeId && savedThemeId !== 'default' && savedThemeId !== 'classic');

  const pricingOrThemeDone =
    role === 'supplier'
      ? hasCustomTheme || manual.has('pricing_or_theme') || claimed.has('pricing_or_theme')
      : (materialsCount >= 1 && productsCount >= 1) ||
        hasCustomTheme ||
        manual.has('pricing_or_theme') ||
        claimed.has('pricing_or_theme');

  const shareStoreDone = manual.has('share_store') || claimed.has('share_store');

  return {
    profile_identity: profileDone,
    first_product: firstProductDone,
    pricing_or_theme: pricingOrThemeDone,
    share_store: shareStoreDone,
  };
}

export function claimOnboardingStepReward(input: {
  accountId: string;
  step: OnboardingStepDefinition;
}): { claimed: boolean; pointsAwarded: number; egpEquivalent: number; state: OnboardingProgressState } {
  const prev = loadOnboardingProgress(input.accountId);
  if (prev.claimedStepIds.includes(input.step.id)) {
    return { claimed: false, pointsAwarded: 0, egpEquivalent: 0, state: prev };
  }

  const cfg = loadLoyaltyConfig();
  mutateAccountWalletLocal({
    accountId: input.accountId,
    walletType: 'packages_wallet',
    type: 'credit',
    points: input.step.rewardPoints,
    reasonAr: `مكافأة مسار البدء السريع: ${input.step.titleAr}`,
    referenceId: `onboarding_step_${input.step.id}`,
    config: cfg,
  });

  const nextState = saveOnboardingProgress(input.accountId, {
    claimedStepIds: [...prev.claimedStepIds, input.step.id],
    manualDoneStepIds: [...prev.manualDoneStepIds, input.step.id],
  });

  return {
    claimed: true,
    pointsAwarded: input.step.rewardPoints,
    egpEquivalent: pointsToEgp(input.step.rewardPoints, cfg),
    state: nextState,
  };
}

export function claimOnboardingGrandBonus(input: {
  accountId: string;
}): { claimed: boolean; pointsAwarded: number; egpEquivalent: number; state: OnboardingProgressState } {
  const prev = loadOnboardingProgress(input.accountId);
  if (prev.grandBonusClaimed) {
    return { claimed: false, pointsAwarded: 0, egpEquivalent: 0, state: prev };
  }

  const cfg = loadLoyaltyConfig();
  mutateAccountWalletLocal({
    accountId: input.accountId,
    walletType: 'packages_wallet',
    type: 'credit',
    points: ONBOARDING_GRAND_BONUS_POINTS,
    reasonAr: 'مكافأة إتمام مسار الترحيب السريع (أول 3 دقائق) بالكامل',
    referenceId: 'onboarding_grand_bonus',
    config: cfg,
  });

  const nextState = saveOnboardingProgress(input.accountId, {
    grandBonusClaimed: true,
  });

  return {
    claimed: true,
    pointsAwarded: ONBOARDING_GRAND_BONUS_POINTS,
    egpEquivalent: pointsToEgp(ONBOARDING_GRAND_BONUS_POINTS, cfg),
    state: nextState,
  };
}
