import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  MessageCircle,
  Palette,
  Play,
  Plus,
  ScanBarcode,
  Share2,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  buildFunnelInvitationCopy,
  buildPackageFunnelUrl,
  buildPersonalizedShareMessage,
  buildStandaloneFunnelUrl,
  captureReferralCodeFromCurrentUrl,
  captureReferrerNameFromCurrentUrl,
  PACKAGE_FUNNELS_CATALOG,
  PackageFunnelDefinition,
  resolveFunnelWithAdminOverride,
  savePendingFunnelSignupIntent,
  StandaloneFunnelKey,
} from '../../data/packageFunnels';
import { WORLD_STOREFRONT_THEMES_LIST } from '../../lib/storefrontThemes';
import { trackAnalyticsEvent } from '../../services/analyticsTrackingService';
import { SharedLandingTopBar, useSharedLandingTheme } from './SharedLandingTopBar';
import { ShamousaFunnelContext, ShamousaLandingWidget } from './ShamousaLandingWidget';

interface PackageFunnelLandingPageProps {
  funnel: PackageFunnelDefinition;
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  onStartSignupWithIntent: (role: 'artisan' | 'supplier') => void;
  onOpenLogin: () => void;
  onOpenFreeCalculator: () => void;
  onOpenMarket: () => void;
  onOpenSuppliersMarket: () => void;
  onOpenAbout?: () => void;
  onOpenFunnelPath: (path: string) => void;
  onGoHome: () => void;
}

const SHOWCASE_CRAFT_IMAGES = [
  { src: '/assets/theme-previews/ceramic-vase.jpg', label: 'فازة خزف مرسومة باليد', price: 380, craft: 'فخار وخزف' },
  { src: '/assets/theme-previews/leather-satchel.jpg', label: 'حقيبة جلد طبيعي هاند ميد', price: 950, craft: 'جلد طبيعي' },
  { src: '/assets/theme-previews/brass-lantern.jpg', label: 'فانوس نحاس مشغول يدوياً', price: 620, craft: 'نحاس وأركت' },
  { src: '/assets/theme-previews/woven-textile.jpg', label: 'نسيج ومكرمية قطن طبيعي', price: 440, craft: 'مكرمية ونسيج' },
  { src: '/assets/theme-previews/silver-jewelry.jpg', label: 'خاتم فضة إسترليني يدوي', price: 540, craft: 'حلي وفضة' },
  { src: '/assets/theme-previews/hero-ceramic.jpg', label: 'طقم تقديم خزف فني', price: 780, craft: 'خزف وديكور' },
];

const PACKAGE_STEP_WALKTHROUGHS: Record<
  string,
  Array<{ title: string; desc: string }>
> = {
  'artisan:core_free': [
    { title: 'اعمل صفحتك الشخصية في دقيقة', desc: 'اكتب نبذتك واختار حرفتك ومستواك عشان العملاء والورش يتعرفوا عليك.' },
    { title: 'ارفع صور لأحلى شغلك في معرضك', desc: 'أضف نماذج من قطعك أو دروسك وشارك رابط صفحتك الشخصية فوراً.' },
    { title: 'ادخل عيلة الشمساوية وابدأ مسار الترحيب', desc: 'اتواصل مع آلاف الفنانين والموردين واكسب نقط هدية في محفظة باقاتك.' },
  ],
  'supplier:core_free': [
    { title: 'أنشئ ملف محلك التجاري مجاناً', desc: 'سجّل اسم المحل والمحافظة وتخصص الخامات اللي بتوفرها للورش.' },
    { title: 'اعرض نبذتك وصور خاماتك الأساسية', desc: 'خلي الحرفيين يعرفوا مكانك وطرق التواصل والشحن عندك بوضوح.' },
    { title: 'انضم لعيلة الشمساوية وسوق الموردين', desc: 'تواصل مباشرة مع أصحاب الورش وافتح باقات إضافية وقت ما تحب.' },
  ],
  'artisan:storefront_catalog': [
    { title: 'اختار شكل متجرك من 74 سمة عالمية', desc: 'جرّب السمات قدامك وبدّل بينها بضغطة واحدة لحد ما تلاقي الستايل اللي يشبه شغلك.' },
    { title: 'ارفع منتجاتك بأسعارها وصورها', desc: 'كل منتج بيطلعله رابط مباشر بصورته وسعره وكود QR جاهز للمشاركة.' },
    { title: 'فعّل البانر وكوبونات الخصم واستقبل طلباتك', desc: 'ابعت رابط متجرك للعملاء على واتساب وتابع كل طلب ومنتجاتك الأكثر مشاهدة.' },
  ],
  'supplier:storefront_catalog': [
    { title: 'جهّز متجر خاماتك بسمة تجارية شيك', desc: 'اختر من 74 سمة جاهزة واعرض أقسام خاماتك (خيط، جلد، ريزن، نحاس...) بترتيب واضح.' },
    { title: 'ارفع الكتالوج بأسعار الجملة والقطاعي', desc: 'اعرض خاماتك في متجرك الخاص وتظهر تلقائياً في سوق الموردين قدام آلاف الورش.' },
    { title: 'استقبل طلبات التوريد من الورش فوراً', desc: 'الورش بتطلب خاماتها من متجرك مباشرة وتوصلك الطلبات جاهزة للتنفيذ.' },
  ],
  'artisan:production_pricing': [
    { title: 'اكتب خامات القطعة ونسبة الهدر', desc: 'الحاسبة بتحسبلك سعر كل جرام أو متر خامة + بدل الهالك والتغليف.' },
    { title: 'أضف ساعات شغلك ومصاريف الورشة', desc: 'قدّر تعب إيدك صح عشان متشتغلش وتلاقي نفسك بتخسر بدون ما تحس.' },
    { title: 'احفظ التسعيرة وانشرها لمتجرك بضغطة', desc: 'النظام يطلعلك سعر الجملة والقطاعي وصافي ربحك الصافي وينزله في الكتالوج.' },
  ],
  'supplier:production_pricing': [
    { title: 'حدّد شرائح أسعار الجملة لكل خامة', desc: 'اضبط سعر القطعة، سعر الدستة، وسعر الكرتونة أو التوريد للورش الكبيرة.' },
    { title: 'اربط الأسعار بتكلفة الشراء الحقيقية', desc: 'لما سعر الخامة يتغير، عدّل مرة واحدة وكل شرائحك تتحدّث بدون لخبطة.' },
    { title: 'اعمل عروض أسعار سريعة للورش', desc: 'ابعت للورشة عرض سعر احترافي واضح بضغطة واحدة وزوّد مبيعات الجملة.' },
  ],
  'artisan:inventory_purchases': [
    { title: 'سجّل خاماتك الحالية وحدّ الأمان', desc: 'اكتب عندك كام بكر أو كيلو أو متر، وحدّد الرقم اللي عايز تنبيه عنده.' },
    { title: 'مع كل أمر شغل الخامة بتتخصم لوحدها', desc: 'مش هتحتاج تعدّ بإيدك تاني — الرصيد بيتحدّث تلقائياً بعد كل قطعة.' },
    { title: 'استلم تنبيه قبل ما الخامة تخلص', desc: 'المنظومة تنبهك بدري وتقترحلك الموردين عشان شغلك ميعطلش أبداً.' },
  ],
  'supplier:inventory_purchases': [
    { title: 'نظّم مخزنك بالوحدة الكبرى والصغرى', desc: 'مثلاً الكرتونة فيها 24 بكرة — بيع بالكرتونة أو بالبكرة والرصيد يتحسب بدقة.' },
    { title: 'سجّل فواتير المشتريات والواردات', desc: 'اعرف متوسط تكلفة كل خامة ومين المورد اللي بتشتري منه بأحسن سعر.' },
    { title: 'تابع النواقص وحركة المخزن لحظياً', desc: 'شوف الأصناف اللي قربت تخلص والأصناف الراكدة في شاشة واحدة.' },
  ],
  'artisan:finance_crm': [
    { title: 'افصل خزن ورشتك عن جيبك الشخصي', desc: 'سجّل خزنة الكاش، خزنة إنستاباي، ومحفظة فودافون كاش كل واحدة لوحدها.' },
    { title: 'سجّل مبيعاتك ومصروفات الورشة اليومية', desc: 'كهرباء، شحن، تغليف، إيجار — كله بيتسجل في ثواني.' },
    { title: 'دوس «هلخصهالك» وشوف صافي ربحك الحقيقي', desc: 'تقرير عربي بسيط يقولك كسبت كام بالظبط ومين العملاء اللي عليهم باقي.' },
  ],
  'supplier:finance_crm': [
    { title: 'سجّل حسابات الورش (كاش وآجل)', desc: 'اعرف كل ورشة سحبت خامات بكام، دفعت كام، وباقي عليها كام وميعاد الاستحقاق.' },
    { title: 'تابع خزن الكاش والتحويلات البنكية', desc: 'راقب رصيدك الفعلي في كل قناة دفع بدون تداخل أو نسيان.' },
    { title: 'اعرف صافي أرباح المحل في أي لحظة', desc: 'كشف حساب جاهز لكل ورشة وتقارير مالية واضحة في ثواني.' },
  ],
  'artisan:hr_pos_branches': [
    { title: 'أضف الصنايعية والمساعدين في الورشة', desc: 'حدّد نظام كل واحد: يومية، راتب شهري، أو شغل بالقطعة.' },
    { title: 'سجّل الحضور والسلف في ثانية', desc: 'أي سلفة أو خصم أو مكافأة بتتسجل فوراً على حساب الصنايعي.' },
    { title: 'صفّي الأسبوع أو الشهر بضغطة واحدة', desc: 'كشف مستحقات واضح ومنصف للجميع بدون أي خلاف أو ورق ضايع.' },
  ],
  'supplier:hr_pos_branches': [
    { title: 'افتح شاشة كاشير الباركود السريعة', desc: 'امسح الباركود أو اختار الخامات، والفاتورة تتجمع فوراً وتخصم من المخزن.' },
    { title: 'اطبع الفاتورة أو ابعتها واتساب للعميل', desc: 'دعم كاش + إنستاباي + آجل على حساب الورشة في نفس الشاشة.' },
    { title: 'قفّل الوردية وراقب كل الفروع من موبايلك', desc: 'شوف مبيعات كل كاشير وكل فرع وصلاحيات الموظفين لحظة بلحظة.' },
  ],
  'artisan:ai_assistants': [
    { title: 'اختار منتجك وافتح «صمّم لي بوست» مع صقر', desc: 'اختار مقاس 1:1 لفيسبوك أو 9:16 لستوري، وصقر يجهزلك بوست شيك بـ QR متجرك.' },
    { title: 'ارفع صورة قطعة وصقر يحللك تكلفتها', desc: 'تحليل ذكي للخامات وساعات العمل وسعر البيع المقترح في ثواني.' },
    { title: 'اسأل شموسة في أي وقت جوه المنظومة', desc: 'بتساعدك تكتب وصف جذاب لمنتجك وتظبط تسويقك وأسئلتك اليومية.' },
  ],
  'supplier:ai_assistants': [
    { title: 'صمّم بوستات عروض الخامات بضغطة', desc: 'صقر بيحول صور خاماتك لبوستات إعلانية جاهزة بأسعار الجملة ورابط متجرك.' },
    { title: 'حلّل الأصناف الأكثر طلباً والنواقص', desc: 'اعرف إيه الخامات اللي الورش بتسأل عليها أكتر عشان تزود مبيعاتك.' },
    { title: 'استعن بشموسة لتنظيم شغلك اليومي', desc: 'مرشدة ذكية معاك خطوة بخطوة في كل أدوات الموردين.' },
  ],
  'standalone:falcon': [
    { title: 'اختار منتجك أو ارفع صورته لصقر', desc: 'سواء قطعة هاند ميد أو عرض خامات — صقر بيفهم شغلك فوراً.' },
    { title: 'جهّز بوست إعلاني جاهز بـ QR متجرك', desc: 'بضغطة واحدة بتختار مقاس فيسبوك أو ستوري وتنزّله جاهز للنشر.' },
    { title: 'استفيد من التحليل الهندسي والتسويقي', desc: 'نصائح تسعير وتسويق حقيقية تزوّد مبيعاتك وتوفر وقتك.' },
  ],
  'standalone:shamousa': [
    { title: 'ابدأ مع شموسة في أول 3 دقائق', desc: 'بتمشي معاك خطوة بخطوة في مسار الترحيب وتكسبك نقط هدية في محفظتك.' },
    { title: 'اسألها بالعامية المصرية في أي وقت', desc: 'عن التسعير، المتجر، التسويق، أو أي مشكلة فنية في حرفتك — أونلاين وأوفلاين!' },
    { title: 'توجيه ذكي على قد باقاتك بالظبط', desc: 'مبتشتتكش أبداً — بتساعدك جوه الباقات اللي أنت شغال عليها وترشحلك الأنسب لما تحتاج.' },
  ],
};

export const PackageFunnelLandingPage: React.FC<PackageFunnelLandingPageProps> = ({
  funnel: rawFunnel,
  isDarkMode = false,
  onToggleTheme,
  onStartSignupWithIntent,
  onOpenLogin,
  onOpenFreeCalculator,
  onOpenMarket,
  onOpenSuppliersMarket,
  onOpenAbout,
  onOpenFunnelPath,
  onGoHome,
}) => {
  const funnel = useMemo(() => resolveFunnelWithAdminOverride(rawFunnel), [rawFunnel]);
  const { theme, headingFont, bodyFont, headingWeight, isEn, isRTL } =
    useSharedLandingTheme(isDarkMode);
  const DirectionalArrow = isRTL ? ArrowLeft : ArrowRight;

  const [copiedLink, setCopiedLink] = useState(false);

  // Curated 6 real storefront themes from WORLD_STOREFRONT_THEMES_LIST
  const realDemoThemes = useMemo(() => {
    const picked = WORLD_STOREFRONT_THEMES_LIST.slice(0, 6);
    return picked;
  }, []);

  // Package-specific interactive preview states
  const [demoThemeIdx, setDemoThemeIdx] = useState(0);
  const [starterTab, setStarterTab] = useState<'profile' | 'portfolio' | 'family'>('profile');
  const [miniMaterials, setMiniMaterials] = useState(145);
  const [miniHours, setMiniHours] = useState(2.5);
  const [miniMargin, setMiniMargin] = useState(45);
  const [supplierQty, setSupplierQty] = useState(25);
  const [rawStockCotton, setRawStockCotton] = useState(4);
  const [warehouseCartons, setWarehouseCartons] = useState(12);
  const [treasuryChannel, setTreasuryChannel] = useState<'all' | 'cash' | 'instapay' | 'wallet'>('all');
  const [ledgerPaidDemo, setLedgerPaidDemo] = useState(false);
  const [workerDays, setWorkerDays] = useState(6);
  const [workerRate, setWorkerRate] = useState(250);
  const [workerAdvance, setWorkerAdvance] = useState(300);
  const [posItems, setPosItems] = useState<Array<{ id: string; name: string; price: number; qty: number }>>([
    { id: 'sku1', name: 'بكرة خيط مكرمية 4 مم', price: 85, qty: 2 },
    { id: 'sku2', name: 'طقم إكسسوار نحاس (10 قطع)', price: 110, qty: 1 },
  ]);
  const [falconTab, setFalconTab] = useState<'poster' | 'vision' | 'studio'>('poster');
  const [falconRatio, setFalconRatio] = useState<'1:1' | '9:16'>('1:1');
  const [shamousaScenario, setShamousaScenario] = useState<'onboarding' | 'pricing' | 'packages'>('onboarding');

  useEffect(() => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    document.title = funnel.ogTitleAr;
    window.scrollTo({ top: 0, behavior: 'auto' });
    // حفظ نية تفعيل الباقة تلقائياً بمجرد الدخول لأي رابط من الـ 20 رابط (مباشر أو إحالة) لضمان تفعيلها فور التسجيل أو تسجيل الدخول
    savePendingFunnelSignupIntent({
      role: funnel.role,
      packageId: funnel.packageId || 'ai_assistants',
      aiChoices: funnel.aiChoices,
      refCode,
      sourceFunnelKey: funnel.key,
    });
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'funnel_view',
      refCode,
    });
  }, [funnel.ogTitleAr, funnel.key, funnel.titleAr, funnel.role, funnel.packageId, funnel.aiChoices]);

  const activeRefCode = useMemo(() => captureReferralCodeFromCurrentUrl(), []);
  const activeReferrerName = useMemo(() => captureReferrerNameFromCurrentUrl(), []);
  const inviteBanner = useMemo(
    () =>
      buildFunnelInvitationCopy({
        packageTitle: funnel.shortLabelAr || funnel.titleAr,
        refCode: activeRefCode,
        referrerName: activeReferrerName,
      }),
    [funnel.shortLabelAr, funnel.titleAr, activeRefCode, activeReferrerName]
  );

  const shareUrl = useMemo(() => {
    if (funnel.kind === 'package' && funnel.packageId) {
      return buildPackageFunnelUrl(
        funnel.role,
        funnel.packageId,
        activeRefCode,
        undefined,
        activeReferrerName
      );
    }
    const standaloneKey = funnel.key.replace(/^standalone:/, '') as StandaloneFunnelKey;
    return buildStandaloneFunnelUrl(standaloneKey, activeRefCode, undefined, activeReferrerName);
  }, [funnel, activeRefCode, activeReferrerName]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      trackAnalyticsEvent({
        targetType: 'funnel',
        targetKey: funnel.key,
        targetLabel: funnel.titleAr,
        eventType: 'share_click',
      });
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {}
  };

  const handleShare = async () => {
    const text = buildPersonalizedShareMessage({
      packageTitle: funnel.shortLabelAr || funnel.titleAr,
      url: shareUrl,
      refCode: activeRefCode,
      referrerName: activeReferrerName,
    });
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'share_click',
    });
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: funnel.ogTitleAr, text, url: shareUrl });
        return;
      } catch {}
    }
    void handleCopy();
  };

  const handleStartSignup = (overrideRole?: 'artisan' | 'supplier') => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    const role = overrideRole || funnel.role;
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'funnel_cta_click',
      refCode,
    });
    savePendingFunnelSignupIntent({
      role,
      packageId: funnel.packageId || 'ai_assistants',
      aiChoices: funnel.aiChoices,
      refCode,
      sourceFunnelKey: funnel.key,
    });
    onStartSignupWithIntent(role);
  };

  const handleOpenLoginWithIntent = () => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    savePendingFunnelSignupIntent({
      role: funnel.role,
      packageId: funnel.packageId || 'ai_assistants',
      aiChoices: funnel.aiChoices,
      refCode,
      sourceFunnelKey: funnel.key,
    });
    onOpenLogin();
  };

  const shamousaFunnelContext: ShamousaFunnelContext = useMemo(
    () => ({
      key: funnel.key,
      titleAr: funnel.titleAr,
      shortLabelAr: funnel.shortLabelAr,
      role: funnel.role,
      packageId: funnel.packageId,
      ctaLabelAr: funnel.ctaLabelAr,
      subheadlineAr: funnel.subheadlineAr,
      highlightsAr: funnel.highlightsAr,
      storyAr: funnel.storyAr,
      problemPointsAr: funnel.problemPointsAr,
    }),
    [funnel]
  );

  // Calculations for interactive widgets
  const miniUnitCost = Math.round(miniMaterials * 1.1 + miniHours * 50 + 25);
  const miniRetail = Math.ceil((miniUnitCost * (1 + miniMargin / 100)) / 5) * 5;
  const miniWholesale = Math.ceil((miniUnitCost * 1.24) / 5) * 5;
  const miniProfit = Math.max(0, miniRetail - miniUnitCost);

  const supplierUnitPrice =
    supplierQty >= 50 ? 58 : supplierQty >= 20 ? 68 : supplierQty >= 10 ? 75 : 85;
  const supplierTierName =
    supplierQty >= 50
      ? 'شريحة كبار الورش (خصم 32%)'
      : supplierQty >= 20
      ? 'شريحة الجملة (خصم 20%)'
      : supplierQty >= 10
      ? 'شريحة نص الجملة (خصم 12%)'
      : 'سعر القطاعي القياسي';

  const workerNetPayout = Math.max(0, workerDays * workerRate - workerAdvance);
  const posTotal = posItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  const steps =
    PACKAGE_STEP_WALKTHROUGHS[funnel.key] ||
    PACKAGE_STEP_WALKTHROUGHS['artisan:core_free'];

  const siblingFunnels = useMemo(() => {
    const roleFunnels = PACKAGE_FUNNELS_CATALOG.filter(
      (f) => f.role === funnel.role && f.key !== funnel.key
    );
    return roleFunnels.slice(0, 4);
  }, [funnel.role, funnel.key]);

  const addPosQuickSku = (id: string, name: string, price: number) => {
    setPosItems((prev) => {
      const existing = prev.find((p) => p.id === id);
      if (existing) {
        return prev.map((p) => (p.id === id ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { id, name, price, qty: 1 }];
    });
  };

  // ============================================================================
  // BESPOKE INTERACTIVE PREVIEW FOR EVERY SINGLE ONE OF THE 16 FUNNELS
  // ============================================================================
  const renderInteractiveShowcase = () => {
    // 1) Storefront & Catalog (Artisan OR Supplier) -> REAL 74-Theme Live Switcher with Real Craft Photos
    if (funnel.packageId === 'storefront_catalog') {
      const activeTheme = realDemoThemes[demoThemeIdx] || realDemoThemes[0];
      const activePhoto = SHOWCASE_CRAFT_IMAGES[demoThemeIdx % SHOWCASE_CRAFT_IMAGES.length];
      const previewBg = activeTheme?.pageBg || '#FAF7F0';
      const previewSurface = activeTheme?.surfaceBg || '#FFFFFF';
      const previewText = activeTheme?.inkColor || '#0C1427';
      const previewAccent = activeTheme?.accentBg || '#EA580C';
      const previewBorder = activeTheme?.borderColor || '#E5DEC9';

      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              <Palette className="w-4 h-4" />
              <span>
                معاينة حية: جرّب تبديل سمات {funnel.role === 'supplier' ? 'متجر الخامات' : 'متجرك الإلكتروني'} (من أصل {WORLD_STOREFRONT_THEMES_LIST.length} سمة)
              </span>
            </div>
            <span className="text-[11px] font-bold" style={{ color: theme.mutedColor }}>
              اضغط على أي سمة وشوف الشكل بيتغير فوراً
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {realDemoThemes.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDemoThemeIdx(idx)}
                style={
                  demoThemeIdx === idx
                    ? { backgroundColor: theme.accentBg, color: theme.accentInk, borderColor: theme.accentBg }
                    : { backgroundColor: theme.softSurfaceBg, color: theme.inkColor, borderColor: theme.borderColor }
                }
                className={`px-3 py-1.5 ${theme.buttonRadius} text-xs font-bold border transition cursor-pointer`}
              >
                {t.nameAr}
              </button>
            ))}
          </div>

          {/* Live Simulated Storefront Card */}
          <div
            style={{
              backgroundColor: previewBg,
              color: previewText,
              borderColor: previewBorder,
            }}
            className="rounded-2xl border overflow-hidden transition-colors duration-300"
          >
            <div
              style={{ borderColor: previewBorder }}
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-[10px] font-bold opacity-70">
                  {funnel.role === 'supplier' ? 'متجر مورد معتمد · الشمساوية' : 'متجر فنان يدوي · الشمساوية'}
                </p>
                <h3 className="text-base font-black">
                  {funnel.role === 'supplier' ? 'بيت النيل لخامات الحرف اليدوية' : 'أتيليه شمس للحرف اليدوية'}
                </h3>
              </div>
              <span
                style={{ backgroundColor: previewAccent, color: '#FFFFFF' }}
                className="px-3 py-1.5 rounded-lg text-[11px] font-black"
              >
                اطلب الآن
              </span>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5">
                <img
                  src={activePhoto.src}
                  alt={activePhoto.label}
                  className="w-full h-44 object-cover rounded-xl border"
                  style={{ borderColor: previewBorder }}
                />
              </div>
              <div className="sm:col-span-7 space-y-2.5">
                <p className="text-[11px] font-bold opacity-75">{activePhoto.craft} · سمة «{activeTheme.nameAr}»</p>
                <h4 className="text-lg font-black leading-snug">
                  {funnel.role === 'supplier'
                    ? 'باقة خامات طبيعية أصلية (توريد للورش جملة وقطاعي)'
                    : activePhoto.label}
                </h4>
                <p className="text-xs opacity-80 leading-relaxed">
                  كل منتج ليه رابط مباشر بيفتح بصورته وسعره على واتساب، مع سلة مشتريات وكوبونات خصم ومتابعة الطلبات.
                </p>
                <div className="flex items-center justify-between pt-2">
                  <span className="font-mono tabular-nums text-xl font-black" style={{ color: previewAccent }}>
                    {activePhoto.price.toLocaleString('ar-EG')} ج.م
                  </span>
                  <div
                    style={{ backgroundColor: previewSurface, borderColor: previewBorder }}
                    className="px-3 py-1.5 rounded-lg border text-[11px] font-bold"
                  >
                    رابط مستقل + QR جاهز
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 2) Core Free Starter (Artisan OR Supplier) -> Interactive Personal Profile + Portfolio + Family Preview
    if (funnel.packageId === 'core_free') {
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              <UserCheck className="w-4 h-4" />
              <span>جرّب معاينة الباقة الأساسية المجانية للأبد</span>
            </div>
            <div className="flex gap-1.5">
              {(
                [
                  ['profile', 'صفحتي الشخصية'],
                  ['portfolio', 'معرض أعمالي'],
                  ['family', 'عيلة الشمساوية'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStarterTab(id)}
                  style={
                    starterTab === id
                      ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                      : { backgroundColor: theme.softSurfaceBg, color: theme.inkColor, borderColor: theme.borderColor }
                  }
                  className={`px-3 py-1.5 ${theme.buttonRadius} text-xs font-bold border transition cursor-pointer`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {starterTab === 'profile' && (
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
            >
              <div className="sm:col-span-4">
                <img
                  src="/assets/theme-previews/hero-ceramic.jpg"
                  alt="معرض فنان الشمساوية"
                  className="w-full h-36 object-cover rounded-xl"
                />
              </div>
              <div className="sm:col-span-8 space-y-2">
                <p className="text-xs font-black" style={{ color: theme.accentText }}>
                  {funnel.role === 'supplier' ? 'ملف مورد خامات معتمد · القاهرة' : 'فنان محترف · خزف وديكور يدوي'}
                </p>
                <h4 className="text-lg font-black">
                  {funnel.role === 'supplier' ? 'مؤسسة الشرق لخامات الحرف اليدوية' : 'ورشة نور للشغل اليدوي'}
                </h4>
                <p className="text-xs leading-relaxed" style={{ color: theme.mutedColor }}>
                  نبذة مرتبة، رابط مباشر تشاركه على صفحتك، شارة مستواك (مبتدئ / محترف / مدرب)، وتحليلات فورية لعدد زيارات صفحتك الشخصية!
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono tabular-nums">
                  <div className="rounded-lg p-2 border" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}>
                    <span className="block text-sm font-black">142</span>
                    <span className="text-[10px] font-sans" style={{ color: theme.mutedColor }}>زيارة للصفحة</span>
                  </div>
                  <div className="rounded-lg p-2 border" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}>
                    <span className="block text-sm font-black">18</span>
                    <span className="text-[10px] font-sans" style={{ color: theme.mutedColor }}>عمل معروض</span>
                  </div>
                  <div className="rounded-lg p-2 border" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}>
                    <span className="block text-sm font-black font-sans text-emerald-600 dark:text-emerald-400">مجاناً</span>
                    <span className="text-[10px] font-sans" style={{ color: theme.mutedColor }}>مجانية للأبد</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {starterTab === 'portfolio' && (
            <div className="grid grid-cols-3 gap-3">
              {SHOWCASE_CRAFT_IMAGES.slice(0, 3).map((item) => (
                <div
                  key={item.label}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
                  className="rounded-xl border overflow-hidden"
                >
                  <img src={item.src} alt={item.label} className="w-full h-28 object-cover" />
                  <div className="p-2.5">
                    <p className="text-xs font-black truncate">{item.label}</p>
                    <p className="text-[10px]" style={{ color: theme.mutedColor }}>{item.craft}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {starterTab === 'family' && (
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-2xl border p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-center gap-2 font-black" style={{ color: theme.accentText }}>
                <Users className="w-4 h-4" />
                <span>مجتمع عيلة الشمساوية التفاعلي</span>
              </div>
              <p className="leading-relaxed" style={{ color: theme.mutedColor }}>
                اسأل أهل الخبرة في حرفتك، شارك شغلك الجديد، اعرف أسعار الخامات في السوق النهاردة، وتواصل مع الموردين والفنانين في مكان واحد محترم وداعم.
              </p>
              <p className="font-bold">
                + مسار الترحيب السريع (3 دقائق) يهديك نقط حقيقية في «محفظة الباقات» فور انضمامك!
              </p>
            </div>
          )}
        </div>
      );
    }

    // 3) Artisan Pricing -> Live Cost, Waste & Profit Slider
    if (funnel.key === 'artisan:production_pricing') {
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              <Calculator className="w-4 h-4" />
              <span>جرّب بنفسك: حرك المؤشرات وشوف السعر الصح والربح الصافي فوراً</span>
            </div>
            <button
              type="button"
              onClick={onOpenFreeCalculator}
              style={{ color: theme.accentText }}
              className="text-xs font-black hover:underline cursor-pointer"
            >
              افتح الحاسبة الكاملة المجانية ←
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span>تكلفة الخامات</span>
                <span className="font-mono tabular-nums font-black">{miniMaterials} ج.م</span>
              </div>
              <input
                type="range"
                min={30}
                max={800}
                step={5}
                value={miniMaterials}
                onChange={(e) => setMiniMaterials(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span>ساعات شغلك اليدوي</span>
                <span className="font-mono tabular-nums font-black">{miniHours} ساعة</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={miniHours}
                onChange={(e) => setMiniHours(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span>هامش الربح المستهدف</span>
                <span className="font-mono tabular-nums font-black">{miniMargin}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={5}
                value={miniMargin}
                onChange={(e) => setMiniMargin(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { label: 'التكلفة الحقيقية (+10% هدر)', val: `${miniUnitCost} ج.م`, highlight: false },
              { label: 'سعر الجملة المقترح', val: `${miniWholesale} ج.م`, highlight: false },
              { label: 'سعر البيع القطاعي', val: `${miniRetail} ج.م`, highlight: true },
              { label: 'صافي ربحك في القطعة', val: `+${miniProfit} ج.م`, highlight: false },
            ].map((k) => (
              <div
                key={k.label}
                style={{
                  backgroundColor: k.highlight ? theme.accentBg : theme.softSurfaceBg,
                  color: k.highlight ? theme.accentInk : theme.inkColor,
                  borderColor: theme.borderColor,
                }}
                className="rounded-xl p-3 border text-center"
              >
                <span className="block text-[10px] font-bold opacity-80">{k.label}</span>
                <span className="block text-lg font-black font-mono tabular-nums mt-0.5">{k.val}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 4) Supplier Wholesale Pricing Tiers -> Interactive Quantity Tier Simulator
    if (funnel.key === 'supplier:production_pricing') {
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <Layers className="w-4 h-4" />
            <span>محاكي شرائح الجملة والقطاعي للورش (حرّك الكمية وشوف السعر بيتحدث تلقائياً)</span>
          </div>

          <label className="block space-y-2 text-xs font-bold">
            <div className="flex justify-between">
              <span>كمية الطلب (بكرة خيط قطن 4 مم)</span>
              <span className="font-mono tabular-nums font-black text-base" style={{ color: theme.accentText }}>
                {supplierQty} بكرة
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              value={supplierQty}
              onChange={(e) => setSupplierQty(Number(e.target.value))}
              className="w-full accent-[#EA580C]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-xl p-3.5 border"
            >
              <span className="block text-[10px] font-bold" style={{ color: theme.mutedColor }}>الشريحة المطبّقة تلقائياً</span>
              <span className="block text-sm font-black mt-1">{supplierTierName}</span>
            </div>
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-xl p-3.5 border text-center"
            >
              <span className="block text-[10px] font-bold" style={{ color: theme.mutedColor }}>سعر البكرة للورشة</span>
              <span className="block text-xl font-black font-mono tabular-nums mt-0.5">{supplierUnitPrice} ج.م</span>
            </div>
            <div
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className="rounded-xl p-3.5 text-center"
            >
              <span className="block text-[10px] font-bold opacity-85">إجمالي فاتورة التوريد</span>
              <span className="block text-xl font-black font-mono tabular-nums mt-0.5">
                {(supplierUnitPrice * supplierQty).toLocaleString('ar-EG')} ج.م
              </span>
            </div>
          </div>
        </div>
      );
    }

    // 5) Artisan Inventory -> Interactive Raw Material Stock & Low-Stock Alert Simulator
    if (funnel.key === 'artisan:inventory_purchases') {
      const isLow = rawStockCotton <= 2;
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <Boxes className="w-4 h-4" />
            <span>جرّب خصم خامة من مخزن الورشة وشوف التنبيه الذكي قبل ما تخلص</span>
          </div>

          <div
            style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
            className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-sm font-black">خيط قطن طبيعي 4 مم (أوف وايت)</p>
              <p className="text-xs" style={{ color: theme.mutedColor }}>
                حد الأمان المضبوط: 2 بكرة · الرصيد الحالي:{' '}
                <strong className="font-mono tabular-nums text-base" style={{ color: isLow ? '#DC2626' : theme.inkColor }}>
                  {rawStockCotton} بكرة
                </strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRawStockCotton((v) => Math.max(0, v - 1))}
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                className={`px-3.5 py-2 ${theme.buttonRadius} text-xs font-black cursor-pointer`}
              >
                نفّذ أمر شغل (-1 بكرة)
              </button>
              <button
                type="button"
                onClick={() => setRawStockCotton((v) => v + 5)}
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
                className={`px-3 py-2 ${theme.buttonRadius} border text-xs font-bold cursor-pointer`}
              >
                + توريد 5
              </button>
            </div>
          </div>

          {isLow ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-black text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تنبيه نواقص فوري: رصيد الخيط وصل لحد الأمان ({rawStockCotton} بكرة) — اطلب من المورد قبل ما شغلك يقف!</span>
              </div>
            </div>
          ) : (
            <p className="text-xs font-bold" style={{ color: theme.mutedColor }}>
              جرّب تضغط «نفّذ أمر شغل» مرتين عشان تشوف تنبيه النواقص الذكي وهو بيشتغل تلقائياً.
            </p>
          )}
        </div>
      );
    }

    // 6) Supplier Warehouse -> Interactive Master/Sub-Unit Converter (Cartons <-> Spools)
    if (funnel.key === 'supplier:inventory_purchases') {
      const subUnitsPerCarton = 24;
      const totalSpools = warehouseCartons * subUnitsPerCarton;
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <Boxes className="w-4 h-4" />
            <span>محاكي المخزن المركزي: ربط الوحدة الكبرى (كرتونة) بالصغرى (بكرة) تلقائياً</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }} className="rounded-xl p-4 border">
              <span className="block text-[11px] font-bold" style={{ color: theme.mutedColor }}>الرصيد بالكرتونة (جملة)</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">{warehouseCartons} كرتونة</span>
            </div>
            <div style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }} className="rounded-xl p-4 border">
              <span className="block text-[11px] font-bold" style={{ color: theme.mutedColor }}>الرصيد بالبكرة (24/كرتونة)</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">{totalSpools.toLocaleString('ar-EG')} بكرة</span>
            </div>
            <div style={{ backgroundColor: theme.accentBg, color: theme.accentInk }} className="rounded-xl p-4">
              <span className="block text-[11px] font-bold opacity-85">قيمة المخزون الحالية</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">
                {(totalSpools * 65).toLocaleString('ar-EG')} ج.م
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWarehouseCartons((v) => Math.max(0, v - 1))}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`px-4 py-2 ${theme.buttonRadius} text-xs font-black cursor-pointer`}
            >
              صرف كرتونة لورشة (-24 بكرة)
            </button>
            <button
              type="button"
              onClick={() => setWarehouseCartons((v) => v + 2)}
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor, color: theme.inkColor }}
              className={`px-4 py-2 ${theme.buttonRadius} border text-xs font-bold cursor-pointer`}
            >
              + استلام فاتورة توريد (+2 كرتونة)
            </button>
          </div>
        </div>
      );
    }

    // 7) Artisan Finance -> Interactive "هلخصهالك" Treasury & Net Profit Switcher
    if (funnel.key === 'artisan:finance_crm') {
      const channels = {
        all: { label: 'إجمالي كل الخزن', sales: 18400, expenses: 7900, net: 10500 },
        cash: { label: 'خزنة الكاش (الورشة)', sales: 6800, expenses: 3400, net: 3400 },
        instapay: { label: 'تحويلات إنستاباي', sales: 7400, expenses: 2900, net: 4500 },
        wallet: { label: 'فودافون كاش', sales: 4200, expenses: 1600, net: 2600 },
      };
      const cur = channels[treasuryChannel];

      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              <Wallet className="w-4 h-4" />
              <span>معاينة شاشة «هلخصهالك» لفصل خزن الورشة ومعرفة صافي ربحك</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'الكل'],
                  ['cash', 'كاش'],
                  ['instapay', 'إنستاباي'],
                  ['wallet', 'فودافون كاش'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTreasuryChannel(id)}
                  style={
                    treasuryChannel === id
                      ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                      : { backgroundColor: theme.softSurfaceBg, color: theme.inkColor, borderColor: theme.borderColor }
                  }
                  className={`px-3 py-1 ${theme.buttonRadius} text-xs font-bold border cursor-pointer`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }} className="rounded-xl p-4 border">
              <span className="block text-[11px] font-bold" style={{ color: theme.mutedColor }}>إيرادات {cur.label}</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">{cur.sales.toLocaleString('ar-EG')} ج.م</span>
            </div>
            <div style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }} className="rounded-xl p-4 border">
              <span className="block text-[11px] font-bold" style={{ color: theme.mutedColor }}>مشتريات ومصروفات</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">{cur.expenses.toLocaleString('ar-EG')} ج.م</span>
            </div>
            <div style={{ backgroundColor: theme.accentBg, color: theme.accentInk }} className="rounded-xl p-4">
              <span className="block text-[11px] font-bold opacity-85">صافي ربح الورشة الحقيقي</span>
              <span className="block text-2xl font-black font-mono tabular-nums mt-1">+{cur.net.toLocaleString('ar-EG')} ج.م</span>
            </div>
          </div>
        </div>
      );
    }

    // 8) Supplier Finance & Credit Ledger -> Interactive Workshop Installment Collector
    if (funnel.key === 'supplier:finance_crm') {
      const remaining = ledgerPaidDemo ? 1500 : 4500;
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <Wallet className="w-4 h-4" />
            <span>معاينة دفتر حسابات الورش الآجل والتحصيل اللحظي</span>
          </div>

          <div
            style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
            className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-sm font-black">ورشة الكرمة للجلود الطبيعية (عميل جملة)</p>
              <p className="text-xs" style={{ color: theme.mutedColor }}>
                إجمالي مسحوبات الشهر: 12,000 ج.م · المتبقي الآجل:{' '}
                <strong className="font-mono tabular-nums text-base" style={{ color: theme.accentText }}>
                  {remaining.toLocaleString('ar-EG')} ج.م
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLedgerPaidDemo((v) => !v)}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`px-4 py-2 ${theme.buttonRadius} text-xs font-black cursor-pointer whitespace-nowrap`}
            >
              {ledgerPaidDemo ? 'إعادة التجربة ↺' : 'تحصيل دفعة 3,000 ج.م (إنستاباي) ✓'}
            </button>
          </div>
          {ledgerPaidDemo && (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              تم تسجيل الدفعة في خزنة إنستاباي وخصمها من مديونية الورشة تلقائياً مع إيصال جاهز للإرسال على واتساب!
            </p>
          )}
        </div>
      );
    }

    // 9) Artisan Team & Wages -> Interactive Daily Wages & Advances Calculator
    if (funnel.key === 'artisan:hr_pos_branches') {
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <Users className="w-4 h-4" />
            <span>جرّب تصفية يومية وسلف صنايعي في الورشة بضغطة واحدة</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-bold">
            <label className="space-y-1.5">
              <div className="flex justify-between">
                <span>أيام الحضور</span>
                <span className="font-mono tabular-nums font-black">{workerDays} أيام</span>
              </div>
              <input
                type="range"
                min={1}
                max={26}
                value={workerDays}
                onChange={(e) => setWorkerDays(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
            <label className="space-y-1.5">
              <div className="flex justify-between">
                <span>قيمة اليومية</span>
                <span className="font-mono tabular-nums font-black">{workerRate} ج.م</span>
              </div>
              <input
                type="range"
                min={100}
                max={600}
                step={25}
                value={workerRate}
                onChange={(e) => setWorkerRate(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
            <label className="space-y-1.5">
              <div className="flex justify-between">
                <span>السلف المسحوبة</span>
                <span className="font-mono tabular-nums font-black">{workerAdvance} ج.م</span>
              </div>
              <input
                type="range"
                min={0}
                max={1500}
                step={50}
                value={workerAdvance}
                onChange={(e) => setWorkerAdvance(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
            </label>
          </div>

          <div
            style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
            className="rounded-xl p-4 flex items-center justify-between"
          >
            <div>
              <span className="block text-[11px] font-bold opacity-85">صافي المستحق للصنايعي (جاهز للصرف)</span>
              <span className="text-xs opacity-90">
                ({workerDays} × {workerRate}) − {workerAdvance} سلف
              </span>
            </div>
            <span className="text-2xl font-black font-mono tabular-nums">
              {workerNetPayout.toLocaleString('ar-EG')} ج.م
            </span>
          </div>
        </div>
      );
    }

    // 10) Supplier POS & Barcode -> Interactive Mini Barcode POS Checkout Register
    if (funnel.key === 'supplier:hr_pos_branches') {
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <ScanBarcode className="w-4 h-4" />
            <span>جرّب كاشير الباركود السريع: اضغط على أي خامة لإضافتها للفاتورة فوراً</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6 space-y-2">
              <p className="text-[11px] font-bold" style={{ color: theme.mutedColor }}>أصناف سريعة (مسح باركود)</p>
              {[
                { id: 'sku1', name: 'بكرة خيط مكرمية 4 مم', price: 85 },
                { id: 'sku2', name: 'طقم إكسسوار نحاس (10 قطع)', price: 110 },
                { id: 'sku3', name: 'كيلو شمع صويا نقي', price: 240 },
              ].map((sku) => (
                <button
                  key={sku.id}
                  type="button"
                  onClick={() => addPosQuickSku(sku.id, sku.name, sku.price)}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
                  className="w-full p-2.5 rounded-xl border flex items-center justify-between text-xs font-bold hover:opacity-90 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" style={{ color: theme.accentText }} />
                    {sku.name}
                  </span>
                  <span className="font-mono tabular-nums font-black">{sku.price} ج.م</span>
                </button>
              ))}
            </div>

            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="sm:col-span-6 rounded-2xl border p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-black">إيصال مبيعات فوري #1042</p>
                {posItems.map((it) => (
                  <div key={it.id} className="flex justify-between text-xs font-bold">
                    <span className="truncate">{it.name} × {it.qty}</span>
                    <span className="font-mono tabular-nums">{(it.price * it.qty).toLocaleString('ar-EG')} ج.م</span>
                  </div>
                ))}
              </div>
              <div
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                className="rounded-xl p-3 flex items-center justify-between"
              >
                <span className="text-xs font-black">الإجمالي النهائي</span>
                <span className="text-xl font-black font-mono tabular-nums">{posTotal.toLocaleString('ar-EG')} ج.م</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 11) Saqr Falcon / AI Assistants -> Interactive Post Designer (1:1 vs 9:16) + Vision Cost Analyzer
    if (funnel.key === 'standalone:falcon' || funnel.packageId === 'ai_assistants') {
      const sampleImg = SHOWCASE_CRAFT_IMAGES[0];
      return (
        <div
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              <Sparkles className="w-4 h-4" />
              <span>جرّب قدرات «صقر الشمساوية» واستوديو تصميم البوستات الذكي</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['poster', 'صمّم لي بوست'],
                  ['vision', 'تحليل صورة وتكلفة'],
                  ['studio', 'استوديو الوصف التسويقي'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFalconTab(id)}
                  style={
                    falconTab === id
                      ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                      : { backgroundColor: theme.softSurfaceBg, color: theme.inkColor, borderColor: theme.borderColor }
                  }
                  className={`px-3 py-1.5 ${theme.buttonRadius} text-xs font-bold border cursor-pointer`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {falconTab === 'poster' && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex justify-center">
                <div
                  className={`relative rounded-2xl overflow-hidden border border-amber-400/40 bg-[#0C1427] text-white p-3.5 flex flex-col justify-between transition-all ${
                    falconRatio === '9:16' ? 'w-48 h-72' : 'w-64 h-64'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black text-amber-300">
                    <span>أتيليه شمس اليدوي</span>
                    <span>{falconRatio}</span>
                  </div>
                  <img
                    src={sampleImg.src}
                    alt={sampleImg.label}
                    className="w-full h-28 object-cover rounded-xl my-2"
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-black truncate">{sampleImg.label}</p>
                    <div className="flex items-center justify-between">
                      <span className="font-mono tabular-nums text-sm font-black text-amber-300">380 ج.م</span>
                      <span className="px-2 py-0.5 rounded bg-white text-[#0C1427] text-[9px] font-black">QR المتجر</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="sm:col-span-7 space-y-3">
                <p className="text-sm font-black">بوست إعلاني جاهز للنشر في ثواني بدون مصمم!</p>
                <p className="text-xs leading-relaxed" style={{ color: theme.mutedColor }}>
                  اختر أي منتج من كتالوجك، حدّد المقاس (مربع لفيسبوك وإنستجرام أو طولي للستوري والريلز)، وصقر يركّبلك الصورة + السعر + كود QR مباشر لمتجرك وتنزّله فوراً!
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFalconRatio('1:1')}
                    style={
                      falconRatio === '1:1'
                        ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                        : { backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }
                    }
                    className={`px-3 py-1.5 ${theme.buttonRadius} border text-xs font-bold cursor-pointer`}
                  >
                    مقاس بوست 1:1
                  </button>
                  <button
                    type="button"
                    onClick={() => setFalconRatio('9:16')}
                    style={
                      falconRatio === '9:16'
                        ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                        : { backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }
                    }
                    className={`px-3 py-1.5 ${theme.buttonRadius} border text-xs font-bold cursor-pointer`}
                  >
                    مقاس ستوري 9:16
                  </button>
                </div>
              </div>
            </div>
          )}

          {falconTab === 'vision' && (
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-2xl border p-4 space-y-2 text-xs leading-relaxed"
            >
              <p className="font-black" style={{ color: theme.accentText }}>
                تحليل صقر الذكي لصورة «فازة خزف مرسومة باليد»:
              </p>
              <p>• خامات وتغليف متوقعة: <strong>115 ج.م</strong> · حرق فرن وهدر 12%: <strong>55 ج.م</strong> · شغل يدوي (2.5 ساعة): <strong>125 ج.م</strong></p>
              <p>• سعر البيع القطاعي المقترح: <strong>380 – 420 ج.م</strong> · صافي الربح المتوقع: <strong>+115 ج.م</strong></p>
            </div>
          )}

          {falconTab === 'studio' && (
            <div
              style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
              className="rounded-2xl border p-4 space-y-2 text-xs leading-relaxed"
            >
              <p className="font-black" style={{ color: theme.accentText }}>نص إعلاني جاهز للنسخ والنشر على فيسبوك وإنستجرام:</p>
              <p>
                «قطعة فنية واحدة معمولة بحب وإتقان يدوي 100%.. تضيف لمسة دفا وأصالة لكل ركن في بيتك ✨ اطلبها دلوقتي مباشرة من متجرنا أو امسح كود الـ QR — الشحن لكل محافظات مصر!»
              </p>
            </div>
          )}
        </div>
      );
    }

    // 12) Standalone Shamousa -> Interactive Guided Scenarios Preview (while keeping floating Shamousa chatbot live!)
    return (
      <div
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
        className={`${theme.cardRadius} border p-5 sm:p-6 space-y-4 shadow-sm`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
            <MessageCircle className="w-4 h-4" />
            <span>شوف إزاي «شموسة» بترافقك جوه المنظومة (وكمان تقدر تكلمها دلوقتي من الأيقونة العائمة تحت!)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['onboarding', 'مسار أول 3 دقائق'],
                ['pricing', 'نصيحة تسعير'],
                ['packages', 'ترشيح الباقة الصح'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setShamousaScenario(id)}
                style={
                  shamousaScenario === id
                    ? { backgroundColor: theme.accentBg, color: theme.accentInk }
                    : { backgroundColor: theme.softSurfaceBg, color: theme.inkColor, borderColor: theme.borderColor }
                }
                className={`px-3 py-1.5 ${theme.buttonRadius} text-xs font-bold border cursor-pointer`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
          className="rounded-2xl border p-4 flex items-start gap-3.5"
        >
          <img
            src="/shamousa_mascot_transparent.png"
            alt="شموسة"
            className="w-16 h-16 object-contain shrink-0"
          />
          <div className="space-y-1.5 text-xs leading-relaxed">
            {shamousaScenario === 'onboarding' && (
              <>
                <p className="font-black text-sm">«أهلاً بيك في عيلة الشمساوية! يلا نجهّز متجرك في 3 خطوات بس..»</p>
                <p style={{ color: theme.mutedColor }}>
                  أول ما تدخل، شموسة بتاخدك بإيدك ترفع شعارك، تضيف أول منتج، وتجرب حاسبة التسعير — ومع كل خطوة بتكسب نقاط هدية في محفظتك!
                </p>
              </>
            )}
            {shamousaScenario === 'pricing' && (
              <>
                <p className="font-black text-sm">«خد بالك! نسيت تحسب هدر الخيط وتغليف الكرتون في القطعة دي..»</p>
                <p style={{ color: theme.mutedColor }}>
                  شموسة بتفكّرك دايماً بالتكاليف المخفية زي الهالك والكهرباء والشحن عشان تطلع دايماً كسبان ومرتاح.
                </p>
              </>
            )}
            {shamousaScenario === 'packages' && (
              <>
                <p className="font-black text-sm">«لو لسه بتبدأ من البيت، الباقة الأساسية + المتجر كفاية جداً كبداية!»</p>
                <p style={{ color: theme.mutedColor }}>
                  شموسة مبتفرضش عليك حاجة — بتسمع شغلك وترشحلك بالظبط الباقة اللي محتاجها دلوقتي، وتقدر تكلمها تحت على الشمال وتجربها بنفسك!
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      style={{
        backgroundColor: theme.pageBg,
        color: theme.inkColor,
        fontFamily: bodyFont,
      }}
      className="min-h-screen w-full max-w-full overflow-x-clip transition-colors duration-300"
    >
      {/* 1. IDENTICAL Unified Top Navigation Bar shared with Main Landing Page */}
      <SharedLandingTopBar
        theme={theme}
        isEn={isEn}
        mode="funnel"
        activeNavKey="funnel"
        onGoHome={onGoHome}
        onOpenLogin={handleOpenLoginWithIntent}
        onOpenRegister={() => handleStartSignup()}
        onOpenRegisterSupplier={() => handleStartSignup('supplier')}
        onOpenMarketplace={onOpenMarket}
        onOpenSuppliersMarket={onOpenSuppliersMarket}
        onOpenAbout={onOpenAbout}
        onOpenFreeCalculator={onOpenFreeCalculator}
        onToggleTheme={onToggleTheme}
      />

      {/* Show personalized member referral strip ONLY when visitor came via an actual member referral link */}
      {(activeRefCode || activeReferrerName) && (
        <div className="bg-[#0B152B] text-[#FAF6EE] border-b border-[#EA580C]/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#EA580C] shrink-0" />
              <p className="text-xs sm:text-sm font-black leading-snug">
                {inviteBanner.headlineText}{' '}
                <span className="font-semibold text-[#F3EBD9] hidden md:inline">
                  — {inviteBanner.subText}
                </span>
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#FBBF24] shrink-0">
              {inviteBanner.badgeText}
            </span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 pb-28">
        {/* 2. Bespoke Package Hero with visible translucent craft photography behind text */}
        <section className="relative overflow-hidden rounded-3xl p-5 sm:p-8 border" style={{ borderColor: theme.borderColor }}>
          <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
            <img
              src={
                funnel.defaultImageUrl && funnel.defaultImageUrl !== '/og-image.jpg'
                  ? funnel.defaultImageUrl
                  : funnel.role === 'supplier'
                  ? '/assets/about/tygos-craft-tech.jpg'
                  : '/assets/about/shams-craft-origin.jpg'
              }
              alt=""
              className="w-full h-full object-cover scale-105"
              style={{ opacity: theme.isDarkTheme ? 0.22 : 0.20 }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: theme.isDarkTheme
                  ? 'linear-gradient(135deg, rgba(7,11,20,0.62) 0%, rgba(7,11,20,0.42) 100%)'
                  : 'linear-gradient(135deg, rgba(250,246,238,0.58) 0%, rgba(250,246,238,0.34) 100%)',
              }}
            />
          </div>
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center gap-2 text-xs font-black" style={{ color: theme.accentText }}>
              {funnel.role === 'supplier' ? (
                <Truck className="w-4 h-4 shrink-0" />
              ) : (
                <Store className="w-4 h-4 shrink-0" />
              )}
              <span>
                {funnel.kind === 'standalone'
                  ? 'صفحة تعريفية مخصصة · منظومة الشمساوية'
                  : funnel.role === 'supplier'
                  ? `باقة مخصصة لموردي الخامات · ${funnel.shortLabelAr}`
                  : `باقة مخصصة للفنانين وأصحاب الورش · ${funnel.shortLabelAr}`}
              </span>
            </div>

            <h1
              style={{ fontFamily: headingFont, fontWeight: headingWeight, color: theme.inkColor }}
              className="text-2xl sm:text-4xl leading-[1.22] tracking-tight"
            >
              {funnel.headlineAr}
            </h1>

            <p className="text-sm sm:text-base font-semibold leading-relaxed" style={{ color: theme.mutedColor }}>
              {funnel.subheadlineAr}
            </p>

            {/* Primary CTA + Quiet Copy/Share */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleStartSignup()}
                style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                className={`px-6 py-3.5 ${theme.buttonRadius} text-sm font-black inline-flex items-center gap-2 hover:opacity-90 transition active:scale-[0.99] cursor-pointer shadow-sm`}
              >
                <Sparkles className="w-4 h-4" />
                <span>{funnel.ctaLabelAr}</span>
                <DirectionalArrow className="w-4 h-4" />
              </button>

              {funnel.key === 'artisan:production_pricing' && (
                <button
                  type="button"
                  onClick={onOpenFreeCalculator}
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: theme.borderColor,
                    color: theme.inkColor,
                  }}
                  className={`px-5 py-3.5 ${theme.buttonRadius} border text-sm font-black inline-flex items-center gap-2 hover:opacity-85 transition cursor-pointer`}
                >
                  <Calculator className="w-4 h-4" style={{ color: theme.accentText }} />
                  <span>جرّب الحاسبة الكاملة مجاناً</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopy}
                style={{
                  backgroundColor: theme.softSurfaceBg,
                  borderColor: theme.borderColor,
                  color: theme.inkColor,
                }}
                className={`px-3.5 py-3 ${theme.buttonRadius} border text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-85 transition cursor-pointer`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'تم نسخ الرابط' : 'نسخ رابط الباقة'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                style={{
                  backgroundColor: theme.softSurfaceBg,
                  borderColor: theme.borderColor,
                  color: theme.inkColor,
                }}
                className={`p-3 ${theme.buttonRadius} border hover:opacity-85 transition cursor-pointer`}
                title="مشاركة الصفحة"
                aria-label="مشاركة الصفحة"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-bold" style={{ color: theme.mutedColor }}>
              الباقة الأساسية مجانية للأبد · وهذه الباقة مفتوحة حالياً مجاناً لفترة محدودة بمناسبة الإطلاق · تفصيل اشتراكك على قد شغلك بس.
            </p>
          </div>

          {/* Right Hero Visual Frame */}
          <div className="lg:col-span-5">
            {funnel.customVideoUrl ? (
              <div
                style={{ borderColor: theme.borderColor }}
                className={`${theme.cardRadius} overflow-hidden border bg-black aspect-video shadow-md`}
              >
                <video
                  src={funnel.customVideoUrl}
                  controls
                  playsInline
                  poster={funnel.customOgImageUrl || funnel.defaultImageUrl || '/og-image.jpg'}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                className={`${theme.cardRadius} border overflow-hidden shadow-md`}
              >
                {funnel.key === 'standalone:shamousa' ? (
                  <div className="p-6 flex flex-col items-center justify-center bg-gradient-to-b from-[#0C1427] to-[#162850] text-white text-center space-y-3">
                    <img
                      src="/shamousa_mascot_transparent.png"
                      alt="شموسة الشمساوية"
                      className="w-44 h-44 object-contain"
                    />
                    <p className="text-sm font-black text-amber-300">شموسة — مرشدتك الذكية في كل خطوة ☀️</p>
                  </div>
                ) : funnel.key === 'standalone:falcon' || funnel.packageId === 'ai_assistants' ? (
                  <div className="p-6 flex flex-col items-center justify-center bg-gradient-to-b from-[#0C1427] to-[#162850] text-white text-center space-y-3">
                    <img
                      src="/falcon_mascot_transparent.png"
                      alt="صقر الشمساوية"
                      className="w-44 h-44 object-contain"
                    />
                    <p className="text-sm font-black text-amber-300">صقر الشمساوية — استوديو البوستات والذكاء الهندسي 🦅</p>
                  </div>
                ) : (
                  <img
                    src={
                      funnel.customOgImageUrl ||
                      (funnel.defaultImageUrl && funnel.defaultImageUrl !== '/og-image.jpg'
                        ? funnel.defaultImageUrl
                        : funnel.role === 'supplier'
                        ? '/assets/theme-previews/woven-textile.jpg'
                        : '/assets/theme-previews/hero-ceramic.jpg')
                    }
                    alt={funnel.titleAr}
                    className="w-full aspect-[4/3] object-cover"
                  />
                )}
              </div>
            )}
          </div>
          </div>
        </section>

        {/* 3. Interactive Package-Specific Live Showcase (Tailored for all 16 funnels!) */}
        <section className="space-y-3">
          {renderInteractiveShowcase()}
        </section>

        {/* 4. Warm Egyptian 3-Step Walkthrough: "هتعمل إيه أول ما تدخل الباقة دي؟" */}
        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-black" style={{ color: theme.accentText }}>
              ببساطة ومن غير تعقيد
            </p>
            <h2
              style={{ fontFamily: headingFont, fontWeight: headingWeight }}
              className="text-2xl sm:text-3xl"
            >
              هتعمل إيه أول ما تدخل «{funnel.shortLabelAr}»؟
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {steps.map((st, idx) => (
              <div
                key={st.title}
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                className={`${theme.cardRadius} border p-5 space-y-2.5`}
              >
                <span
                  style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
                  className="inline-flex w-8 h-8 rounded-lg items-center justify-center font-mono tabular-nums text-sm font-black"
                >
                  {idx + 1}
                </span>
                <h3 className="text-base font-black leading-snug">{st.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.mutedColor }}>
                  {st.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Problem vs Solution Story */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
            className={`lg:col-span-5 ${theme.cardRadius} border p-6 space-y-4`}
          >
            <h2 className="text-lg font-black">ليه عملنا الباقة دي مخصوص ليك؟</h2>
            <p className="text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
              {funnel.storyAr}
            </p>
            <ul className="space-y-2.5 pt-1">
              {funnel.problemPointsAr.map((pt, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs font-bold leading-relaxed">
                  <span className="mt-1.5 w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
            className={`lg:col-span-7 ${theme.cardRadius} border p-6 space-y-4`}
          >
            <h2 className="text-lg font-black">كل اللي هتستفيد بيه جوه «{funnel.shortLabelAr}»</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {funnel.highlightsAr.map((hl, i) => (
                <div
                  key={i}
                  style={{ backgroundColor: theme.softSurfaceBg, borderColor: theme.borderColor }}
                  className="rounded-xl p-3.5 border flex items-start gap-2.5"
                >
                  <CheckCircle2
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: theme.accentText }}
                  />
                  <span className="text-xs font-bold leading-relaxed">{hl}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Clean Closing Conversion Band */}
        <section
          style={{ backgroundColor: '#0C1427', borderColor: theme.borderColor }}
          className={`${theme.cardRadius} border text-white p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6`}
        >
          <div className="space-y-2 max-w-2xl">
            <h2
              style={{ fontFamily: headingFont, fontWeight: headingWeight }}
              className="text-2xl sm:text-3xl leading-tight"
            >
              جاهز تبدأ في «{funnel.shortLabelAr}»؟
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              سجّل حسابك المجاني في دقيقة واحدة، وهتلاقي الباقة متفعلة وجاهزة على حسابك فوراً بدون أي خطوات معقدة — وشموسة مستنياك جوه تساعدك في كل خطوة.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleStartSignup()}
              style={{ backgroundColor: theme.accentBg, color: theme.accentInk }}
              className={`px-6 py-3.5 ${theme.buttonRadius} text-sm font-black inline-flex items-center gap-2 hover:opacity-90 transition cursor-pointer`}
            >
              <Play className="w-4 h-4" />
              <span>{funnel.ctaLabelAr}</span>
            </button>
          </div>
        </section>

        {/* 7. Explore Other Dedicated Package Pages */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black">
              استكشف باقات تانية في منظومة الشمساوية
            </h3>
            <button
              type="button"
              onClick={onGoHome}
              style={{ color: theme.accentText }}
              className="text-xs font-black hover:underline cursor-pointer"
            >
              عرض المنظومة الرئيسية بالكامل ←
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {siblingFunnels.map((sf) => (
              <button
                key={sf.key}
                type="button"
                onClick={() => onOpenFunnelPath(sf.path)}
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                className={`${theme.cardRadius} border p-4 text-start hover:opacity-90 transition cursor-pointer space-y-1.5`}
              >
                <span className="block text-sm font-black">{sf.shortLabelAr}</span>
                <span className="block text-[11px] line-clamp-2" style={{ color: theme.mutedColor }}>
                  {sf.subheadlineAr}
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* 8. Context-Aware Floating Shamousa Chatbot (Same exact floating Shamousa as main landing page!) */}
      <ShamousaLandingWidget
        activeFilter={null}
        onApplyFilter={() => {}}
        onNavigateAction={(action) => {
          if (action === 'register_supplier') handleStartSignup('supplier');
          else if (action === 'open_marketplace') onOpenMarket();
          else if (action === 'open_suppliers_market') onOpenSuppliersMarket();
          else if (action === 'open_login') onOpenLogin();
          else handleStartSignup('artisan');
        }}
        funnelContext={shamousaFunnelContext}
        onNavigateFunnelPath={onOpenFunnelPath}
        onStartCurrentFunnelSignup={() => handleStartSignup()}
      />
    </div>
  );
};
