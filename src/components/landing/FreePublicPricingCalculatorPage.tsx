import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  Copy,
  Layers,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildFunnelInvitationCopy,
  buildPersonalizedShareMessage,
  buildStandaloneFunnelUrl,
  captureReferralCodeFromCurrentUrl,
  captureReferrerNameFromCurrentUrl,
  resolveFunnelWithAdminOverride,
  SavedFreeCalcDraft,
  savePendingFunnelSignupIntent,
  STANDALONE_FUNNELS_CATALOG,
} from '../../data/packageFunnels';
import { trackAnalyticsEvent } from '../../services/analyticsTrackingService';
import { SharedLandingTopBar, useSharedLandingTheme } from './SharedLandingTopBar';
import { ShamousaFunnelContext, ShamousaLandingWidget } from './ShamousaLandingWidget';

interface MaterialRow {
  id: string;
  name: string;
  cost: number;
}

interface FreePublicPricingCalculatorPageProps {
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  onStartSignupWithIntent: (role: 'artisan' | 'supplier') => void;
  onOpenLogin: () => void;
  onGoHome: () => void;
  onOpenMarket: () => void;
  onOpenSuppliersMarket: () => void;
  onOpenAbout?: () => void;
  onOpenFunnelPath: (path: string) => void;
}

const CRAFT_PRESETS: Array<{
  label: string;
  productName: string;
  materials: Array<{ name: string; cost: number }>;
  wastePercent: number;
  laborHours: number;
  hourlyRate: number;
  overheadCost: number;
  profitMarginPercent: number;
}> = [
  {
    label: 'مكرمية وديكور',
    productName: 'معلقة مكرمية حائط مقاس وسط',
    materials: [
      { name: 'خيط قطن 4 مم (600 جم)', cost: 95 },
      { name: 'فرع خشب طبيعي معالج', cost: 35 },
      { name: 'تغليف كرتون وكارت براند', cost: 20 },
    ],
    wastePercent: 8,
    laborHours: 3,
    hourlyRate: 45,
    overheadCost: 25,
    profitMarginPercent: 45,
  },
  {
    label: 'جلد طبيعي',
    productName: 'محفظة جلد طبيعي هاند ميد',
    materials: [
      { name: 'جلد بقري طبيعي (2 قدم)', cost: 140 },
      { name: 'خيط مشمع وكبسولة نحاس', cost: 25 },
      { name: 'بوكس هدايا وكيس قماش', cost: 30 },
    ],
    wastePercent: 12,
    laborHours: 2.5,
    hourlyRate: 55,
    overheadCost: 30,
    profitMarginPercent: 50,
  },
  {
    label: 'شموع وريزن',
    productName: 'شمعة صويا معطرة في برطمان فخار',
    materials: [
      { name: 'شمع صويا + زيت عطري فرنسي', cost: 65 },
      { name: 'برطمان فخار يدوي + فتيل خشب', cost: 45 },
      { name: 'استيكر وتغليف فقاعات', cost: 18 },
    ],
    wastePercent: 10,
    laborHours: 1,
    hourlyRate: 40,
    overheadCost: 20,
    profitMarginPercent: 55,
  },
  {
    label: 'فخار وخزف',
    productName: 'مج خزف مرسوم باليد',
    materials: [
      { name: 'طينة خزف + جليز وألوان', cost: 45 },
      { name: 'حرق فرن كهرباء (حصّة القطعة)', cost: 50 },
      { name: 'تغليف آمن ضد الكسر', cost: 22 },
    ],
    wastePercent: 15,
    laborHours: 2,
    hourlyRate: 50,
    overheadCost: 25,
    profitMarginPercent: 50,
  },
];

export const FreePublicPricingCalculatorPage: React.FC<FreePublicPricingCalculatorPageProps> = ({
  isDarkMode = false,
  onToggleTheme,
  onStartSignupWithIntent,
  onOpenLogin,
  onGoHome,
  onOpenMarket,
  onOpenSuppliersMarket,
  onOpenAbout,
  onOpenFunnelPath,
}) => {
  const funnel = useMemo(
    () => resolveFunnelWithAdminOverride(STANDALONE_FUNNELS_CATALOG.free_calculator),
    []
  );
  const { theme, bodyFont, isEn } = useSharedLandingTheme(isDarkMode);
  const shamousaContext: ShamousaFunnelContext = useMemo(
    () => ({
      key: funnel.key,
      titleAr: funnel.titleAr,
      shortLabelAr: funnel.shortLabelAr,
      role: 'artisan',
      packageId: 'production_pricing',
      ctaLabelAr: funnel.ctaLabelAr,
      subheadlineAr: funnel.subheadlineAr,
      highlightsAr: funnel.highlightsAr,
      storyAr: funnel.storyAr,
      problemPointsAr: funnel.problemPointsAr,
    }),
    [funnel]
  );

  const [productName, setProductName] = useState('معلقة مكرمية حائط مقاس وسط');
  const [craftType, setCraftType] = useState('مكرمية وديكور');
  const [materials, setMaterials] = useState<MaterialRow[]>([
    { id: 'm1', name: 'خيط قطن 4 مم (600 جم)', cost: 95 },
    { id: 'm2', name: 'فرع خشب طبيعي معالج', cost: 35 },
    { id: 'm3', name: 'تغليف كرتون وكارت براند', cost: 20 },
  ]);
  const [wastePercent, setWastePercent] = useState(8);
  const [laborHours, setLaborHours] = useState(3);
  const [hourlyRate, setHourlyRate] = useState(45);
  const [overheadCost, setOverheadCost] = useState(25);
  const [profitMarginPercent, setProfitMarginPercent] = useState(45);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    document.title = funnel.ogTitleAr;
    savePendingFunnelSignupIntent({
      role: 'artisan',
      packageId: 'production_pricing',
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
  }, [funnel.ogTitleAr, funnel.key, funnel.titleAr]);

  const calc = useMemo(() => {
    const rawMaterials = materials.reduce((sum, m) => sum + (Number(m.cost) || 0), 0);
    const wasteValue = rawMaterials * (Math.max(0, Number(wastePercent) || 0) / 100);
    const laborValue = Math.max(0, Number(laborHours) || 0) * Math.max(0, Number(hourlyRate) || 0);
    const overhead = Math.max(0, Number(overheadCost) || 0);
    const unitCost = rawMaterials + wasteValue + laborValue + overhead;

    const marginRatio = Math.max(5, Number(profitMarginPercent) || 0) / 100;
    const retailPrice = Math.ceil((unitCost * (1 + marginRatio)) / 5) * 5;
    const wholesalePrice = Math.ceil((unitCost * (1 + Math.max(0.18, marginRatio * 0.55))) / 5) * 5;
    const netProfitPerUnit = Math.max(0, retailPrice - unitCost);
    const netProfit10Units = netProfitPerUnit * 10;
    const actualMarginPct = retailPrice > 0 ? Math.round((netProfitPerUnit / retailPrice) * 100) : 0;

    return {
      rawMaterials,
      wasteValue,
      laborValue,
      overhead,
      unitCost: Math.round(unitCost),
      retailPrice,
      wholesalePrice,
      netProfitPerUnit: Math.round(netProfitPerUnit),
      netProfit10Units: Math.round(netProfit10Units),
      actualMarginPct,
    };
  }, [materials, wastePercent, laborHours, hourlyRate, overheadCost, profitMarginPercent]);

  const applyPreset = (preset: (typeof CRAFT_PRESETS)[number]) => {
    setCraftType(preset.label);
    setProductName(preset.productName);
    setMaterials(
      preset.materials.map((m, idx) => ({
        id: `preset_${Date.now()}_${idx}`,
        name: m.name,
        cost: m.cost,
      }))
    );
    setWastePercent(preset.wastePercent);
    setLaborHours(preset.laborHours);
    setHourlyRate(preset.hourlyRate);
    setOverheadCost(preset.overheadCost);
    setProfitMarginPercent(preset.profitMarginPercent);
    setActiveStep(2);
  };

  const addMaterialRow = () => {
    setMaterials((prev) => [
      ...prev,
      { id: `m_${Date.now()}`, name: '', cost: 0 },
    ]);
    setActiveStep(2);
  };

  const removeMaterialRow = (id: string) => {
    setMaterials((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const handleSaveAndSignup = () => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'funnel_cta_click',
      refCode,
    });
    const draft: SavedFreeCalcDraft = {
      productName: productName.trim() || 'منتج يدوي جديد',
      craftType,
      materialsCost: calc.rawMaterials,
      wastePercent,
      laborHours,
      hourlyRate,
      overheadCost,
      profitMarginPercent,
      unitCost: calc.unitCost,
      retailPrice: calc.retailPrice,
      wholesalePrice: calc.wholesalePrice,
      netProfitPerUnit: calc.netProfitPerUnit,
      createdAt: new Date().toISOString(),
    };
    savePendingFunnelSignupIntent({
      role: 'artisan',
      packageId: 'production_pricing',
      refCode,
      sourceFunnelKey: funnel.key,
      savedCalcDraft: draft,
    });
    onStartSignupWithIntent('artisan');
  };

  const activeRefCode = useMemo(() => captureReferralCodeFromCurrentUrl(), []);
  const activeReferrerName = useMemo(() => captureReferrerNameFromCurrentUrl(), []);
  const inviteBanner = useMemo(
    () =>
      buildFunnelInvitationCopy({
        packageTitle: 'حاسبة التسعير المجانية',
        refCode: activeRefCode,
        referrerName: activeReferrerName,
      }),
    [activeRefCode, activeReferrerName]
  );

  const shareUrl = useMemo(
    () => buildStandaloneFunnelUrl('free_calculator', activeRefCode, undefined, activeReferrerName),
    [activeRefCode, activeReferrerName]
  );

  const handleCopyShareLink = async () => {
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

  const handleNativeShare = async () => {
    const text = buildPersonalizedShareMessage({
      packageTitle: 'حاسبة التسعير المجانية',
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
        await navigator.share({
          title: funnel.ogTitleAr,
          text,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    void handleCopyShareLink();
  };

  return (
    <div
      dir="rtl"
      style={{
        backgroundColor: theme.pageBg,
        color: theme.inkColor,
        fontFamily: bodyFont,
      }}
      className="min-h-screen transition-colors"
    >
      {/* Unified Shared Top Navigation Bar (Identical to Main Landing Page) */}
      <SharedLandingTopBar
        theme={theme}
        isEn={isEn}
        mode="funnel"
        activeNavKey="calculator"
        onGoHome={onGoHome}
        onOpenLogin={() => {
          const refCode = captureReferralCodeFromCurrentUrl() || undefined;
          savePendingFunnelSignupIntent({
            role: 'artisan',
            packageId: 'production_pricing',
            refCode,
            sourceFunnelKey: funnel.key,
          });
          onOpenLogin();
        }}
        onOpenRegister={handleSaveAndSignup}
        onOpenRegisterSupplier={() => onStartSignupWithIntent('supplier')}
        onOpenMarketplace={onOpenMarket}
        onOpenSuppliersMarket={onOpenSuppliersMarket}
        onOpenAbout={onOpenAbout}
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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 pb-24">
        {/* Editorial Hero Header with visible translucent workshop photography behind text */}
        <section className="relative overflow-hidden rounded-3xl p-5 sm:p-7 border border-[#DFD2BA] dark:border-[#1F325C]">
          <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
            <img
              src="/assets/about/shams-craft-origin.jpg"
              alt=""
              className="w-full h-full object-cover scale-105"
              style={{ opacity: theme.isDarkTheme ? 0.22 : 0.20 }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: theme.isDarkTheme
                  ? 'linear-gradient(135deg, rgba(7,11,20,0.62) 0%, rgba(7,11,20,0.40) 100%)'
                  : 'linear-gradient(135deg, rgba(250,246,238,0.58) 0%, rgba(250,246,238,0.34) 100%)',
              }}
            />
          </div>
          <div className="relative z-10 space-y-4 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-[#C2410C] dark:text-[#FBBF24]">
              <Calculator className="w-4 h-4" />
              <span>أداة مجانية 100% بدون تسجيل دخول · من منظومة الشمساوية</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  copiedLink
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                }`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'تم النسخ' : 'نسخ رابط الحاسبة'}</span>
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="p-1.5 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#F7F3EA] hover:border-[#EA580C] transition cursor-pointer"
                title="مشاركة الحاسبة"
                aria-label="مشاركة الحاسبة"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black leading-tight text-[#0B152B] dark:text-[#F7F3EA]">
            {funnel.headlineAr}
          </h1>
          <p className="text-sm sm:text-base font-semibold text-[#111827] dark:text-[#F1F5F9] leading-relaxed">
            {funnel.subheadlineAr}
          </p>

          {/* Quick Craft Preset Strip */}
          <div className="pt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-black text-[#0B152B] dark:text-[#E2E8F0]">
              جرّب مثال سريع لحرفتك:
            </span>
            {CRAFT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  craftType === preset.label
                    ? 'bg-[#EA580C] text-white border-[#EA580C]'
                    : 'bg-white dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          </div>
        </section>

        {/* Interactive Guided Progress Bar (Steps 1 -> 4) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { num: 1 as const, label: '١. اسم القطعة' },
            { num: 2 as const, label: '٢. الخامات والهدر' },
            { num: 3 as const, label: '٣. وقتك ومصاريفك' },
            { num: 4 as const, label: '٤. هامش الربح والسعر' },
          ].map((st) => {
            const isCurrent = activeStep === st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => setActiveStep(st.num)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-black text-right transition cursor-pointer ${
                  isCurrent
                    ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] border-[#0C1427] dark:border-[#F59E0B]'
                    : 'bg-white dark:bg-[#0D162E] border-[#E5DEC9] dark:border-[#1E2E52] text-[#475569] dark:text-[#94A3B8] hover:border-[#EA580C]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Workspace: Interactive Calculator Inputs + Sticky Live Pricing Sheet */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right Column (RTL): Guided Form */}
          <div className="lg:col-span-7 space-y-5">
            {/* Step 1: Product Identity */}
            <div
              onClick={() => setActiveStep(1)}
              className={`rounded-2xl bg-white dark:bg-[#0D162E] border p-5 space-y-4 transition ${
                activeStep === 1
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/20'
                  : 'border-[#E5DEC9] dark:border-[#1E2E52]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  ١. اسم القطعة أو المنتج
                </h2>
                <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  الخطوة الأولى
                </span>
              </div>
              <input
                type="text"
                value={productName}
                onFocus={() => setActiveStep(1)}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="مثال: شنطة خرز لولي يدوية / مج خزف مرسوم"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-sm font-bold text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* Step 2: Materials + Waste */}
            <div
              onClick={() => setActiveStep(2)}
              className={`rounded-2xl bg-white dark:bg-[#0D162E] border p-5 space-y-4 transition ${
                activeStep === 2
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/20'
                  : 'border-[#E5DEC9] dark:border-[#1E2E52]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                    ٢. خامات القطعة ونسبة الهدر
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    اكتب كل خامة وتكلفتها بالجنيه للقطعة الواحدة (شاملة التغليف).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addMaterialRow}
                  className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>خامة</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {materials.map((row, idx) => (
                  <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={row.name}
                      onFocus={() => setActiveStep(2)}
                      onChange={(e) =>
                        setMaterials((prev) =>
                          prev.map((m) => (m.id === row.id ? { ...m, name: e.target.value } : m))
                        )
                      }
                      placeholder={`اسم الخامة #${idx + 1}`}
                      className="col-span-7 sm:col-span-8 px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-bold focus:outline-none focus:border-[#EA580C]"
                    />
                    <div className="col-span-4 sm:col-span-3 relative">
                      <input
                        type="number"
                        min={0}
                        value={row.cost}
                        onFocus={() => setActiveStep(2)}
                        onChange={(e) =>
                          setMaterials((prev) =>
                            prev.map((m) =>
                              m.id === row.id ? { ...m, cost: Math.max(0, Number(e.target.value)) } : m
                            )
                          )
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-mono font-bold tabular-nums text-left focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMaterialRow(row.id)}
                      disabled={materials.length <= 1}
                      className="col-span-1 p-2 rounded-xl text-[#64748B] hover:text-rose-600 disabled:opacity-30 cursor-pointer flex items-center justify-center"
                      title="حذف الخامة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  نسبة الهدر والفاقد المتوقع ({wastePercent}%)
                </label>
                <div className="flex items-center gap-3 w-full sm:w-56">
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={wastePercent}
                    onChange={(e) => {
                      setActiveStep(2);
                      setWastePercent(Number(e.target.value));
                    }}
                    className="w-full accent-[#EA580C] cursor-pointer"
                  />
                  <span className="text-xs font-mono font-black tabular-nums w-12 text-left text-[#C2410C] dark:text-[#FBBF24]">
                    {Math.round(calc.wasteValue)} ج.م
                  </span>
                </div>
              </div>
            </div>

            {/* Step 3: Labor & Workshop Overhead */}
            <div
              onClick={() => setActiveStep(3)}
              className={`rounded-2xl bg-white dark:bg-[#0D162E] border p-5 space-y-4 transition ${
                activeStep === 3
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/20'
                  : 'border-[#E5DEC9] dark:border-[#1E2E52]'
              }`}
            >
              <div>
                <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  ٣. وقت شغلك اليدوي + مصاريف الورشة
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  وقتك ليه ثمن حقيقي! احسب ساعات الشغل وأجر الساعة عشان متظلمش نفسك.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1.5">
                  <span className="block text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">
                    عدد ساعات الشغل
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={laborHours}
                    onFocus={() => setActiveStep(3)}
                    onChange={(e) => setLaborHours(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-sm font-mono font-bold tabular-nums focus:outline-none focus:border-[#EA580C]"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">
                    أجر الساعة (ج.م)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={hourlyRate}
                    onFocus={() => setActiveStep(3)}
                    onChange={(e) => setHourlyRate(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-sm font-mono font-bold tabular-nums focus:outline-none focus:border-[#EA580C]"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">
                    مصاريف غير مباشرة (ج.م)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={overheadCost}
                    onFocus={() => setActiveStep(3)}
                    onChange={(e) => setOverheadCost(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-sm font-mono font-bold tabular-nums focus:outline-none focus:border-[#EA580C]"
                  />
                </label>
              </div>
            </div>

            {/* Step 4: Target Profit Margin */}
            <div
              onClick={() => setActiveStep(4)}
              className={`rounded-2xl bg-white dark:bg-[#0D162E] border p-5 space-y-3 transition ${
                activeStep === 4
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/20'
                  : 'border-[#E5DEC9] dark:border-[#1E2E52]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  ٤. هامش الربح المستهدف فوق التكلفة
                </h2>
                <span className="text-base font-mono font-black tabular-nums text-[#EA580C] dark:text-[#FBBF24]">
                  {profitMarginPercent}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={150}
                step={5}
                value={profitMarginPercent}
                onChange={(e) => {
                  setActiveStep(4);
                  setProfitMarginPercent(Number(e.target.value));
                }}
                className="w-full accent-[#EA580C] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                <span>15% (تنافسي)</span>
                <span>50% (متوازن)</span>
                <span>100%+ (قطع فنية خاصة)</span>
              </div>
            </div>
          </div>

          {/* Left Column (RTL): Sticky Results Ledger & Conversion CTA */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className="rounded-2xl bg-[#0C1427] text-[#F7F3EA] border border-[#22355E] p-6 space-y-5">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[#FBBF24]">
                  الخلاصة الفورية للتسعير العادل
                </span>
                <h3 className="text-lg font-black leading-snug truncate">
                  {productName.trim() || 'قطعتك اليدوية'}
                </h3>
              </div>

              {/* Primary Retail Price */}
              <div className="rounded-xl bg-[#132040] border border-[#22355E] p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-bold text-[#CBD5E1]">
                    سعر البيع القطاعي المقترح
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">
                    مقرب لأقرب 5 جنيه · نسبة ربح {calc.actualMarginPct}%
                  </span>
                </div>
                <div className="text-left font-mono tabular-nums">
                  <span className="text-3xl font-black text-[#FBBF24]">
                    {calc.retailPrice.toLocaleString('ar-EG')}
                  </span>
                  <span className="block text-xs font-sans font-bold text-[#CBD5E1]">جنيه مصري</span>
                </div>
              </div>

              {/* Breakdown Rows */}
              <dl className="divide-y divide-[#1E2E52] text-xs font-bold">
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-[#CBD5E1]">إجمالي الخامات + التغليف</dt>
                  <dd className="font-mono tabular-nums">{calc.rawMaterials.toLocaleString('ar-EG')} ج.م</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-[#CBD5E1]">بدل الهدر والفاقد ({wastePercent}%)</dt>
                  <dd className="font-mono tabular-nums">{Math.round(calc.wasteValue).toLocaleString('ar-EG')} ج.م</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-[#CBD5E1]">قيمة شغلك اليدوي ({laborHours} س)</dt>
                  <dd className="font-mono tabular-nums">{Math.round(calc.laborValue).toLocaleString('ar-EG')} ج.م</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-[#CBD5E1]">مصاريف الورشة غير المباشرة</dt>
                  <dd className="font-mono tabular-nums">{calc.overhead.toLocaleString('ar-EG')} ج.م</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between text-sm">
                  <dt className="text-white font-black">التكلفة الحقيقية للقطعة</dt>
                  <dd className="font-mono tabular-nums font-black text-white">
                    {calc.unitCost.toLocaleString('ar-EG')} ج.م
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-[#CBD5E1]">سعر الجملة المقترح</dt>
                  <dd className="font-mono tabular-nums text-sky-300">
                    {calc.wholesalePrice.toLocaleString('ar-EG')} ج.م
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt className="text-emerald-300 font-black">صافي الربح (للقطعة / لـ 10 قطع)</dt>
                  <dd className="font-mono tabular-nums text-emerald-300 font-black">
                    {calc.netProfitPerUnit.toLocaleString('ar-EG')} ج.م · ({calc.netProfit10Units.toLocaleString('ar-EG')} ج.م)
                  </dd>
                </div>
              </dl>

              {/* Main Conversion CTA — Saves draft & activates production_pricing seamlessly */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleSaveAndSignup}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-black inline-flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{funnel.ctaLabelAr}</span>
                  <ArrowRight className="w-4 h-4 rotate-180" />
                </button>
                <p className="text-[11px] text-center text-[#94A3B8] leading-relaxed">
                  بضغطة واحدة هنحفظ تسعيرتك ونفعّل لك «باقة التصنيع والتسعير الذكي» فوراً مجاناً بدون أي شاشات بيع إضافية.
                </p>
              </div>
            </div>

            {/* Quiet Secondary Links */}
            <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-4 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#475569] dark:text-[#CBD5E1] font-bold">
                <Layers className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span>تسوّق إبداعات فناني الشمساوية</span>
              </div>
              <button
                type="button"
                onClick={onOpenMarket}
                className="font-black text-[#EA580C] dark:text-[#FBBF24] hover:underline whitespace-nowrap cursor-pointer"
              >
                فتح السوق
              </button>
            </div>
          </aside>
        </div>
      </main>

      {/* Context-Aware Floating Shamousa Chatbot */}
      <ShamousaLandingWidget
        activeFilter={null}
        onApplyFilter={() => {}}
        onNavigateAction={(action) => {
          if (action === 'register_supplier') onStartSignupWithIntent('supplier');
          else if (action === 'open_marketplace') onOpenMarket();
          else if (action === 'open_suppliers_market') onOpenSuppliersMarket();
          else if (action === 'open_login') onOpenLogin();
          else handleSaveAndSignup();
        }}
        funnelContext={shamousaContext}
        onNavigateFunnelPath={onOpenFunnelPath}
        onStartCurrentFunnelSignup={handleSaveAndSignup}
      />
    </div>
  );
};
