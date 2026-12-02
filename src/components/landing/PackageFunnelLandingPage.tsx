import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  MessageCircle,
  Moon,
  Palette,
  Play,
  Send,
  Share2,
  Sparkles,
  Store,
  Sun,
  Truck,
} from 'lucide-react';
import {
  buildPackageFunnelUrl,
  buildStandaloneFunnelUrl,
  captureReferralCodeFromCurrentUrl,
  PackageFunnelDefinition,
  resolveFunnelWithAdminOverride,
  savePendingFunnelSignupIntent,
  StandaloneFunnelKey,
} from '../../data/packageFunnels';
import { getPublicAppOrigin } from '../../lib/runtimeConfig';
import { trackAnalyticsEvent } from '../../services/analyticsTrackingService';

interface PackageFunnelLandingPageProps {
  funnel: PackageFunnelDefinition;
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
  onStartSignupWithIntent: (role: 'artisan' | 'supplier') => void;
  onOpenFreeCalculator: () => void;
  onOpenMarket: () => void;
  onOpenSuppliersMarket: () => void;
  onGoHome: () => void;
}

const SHAMOUSA_PUBLIC_QA: Array<{ q: string; a: string }> = [
  {
    q: 'إيه هي منظومة الشمساوية وبتفيدني في إيه؟',
    a: 'منظومة الشمساوية بتجمعلك كل أدوات ورشتك أو متجرك في مكان واحد: متجر إلكتروني بـ 74 سمة، حاسبة تسعير دقيقة، مخازن ومشتريات، حسابات وفواتير، ومساعدين ذكيين (أنا شموسة وأخويا صقر). ومش مجبر تاخد كل حاجة — بتفصّل اشتراكك على قد احتياجك بس!',
  },
  {
    q: 'هل الاشتراك مجاني ولا بفلوس؟',
    a: 'الباقة الأساسية التأسيسية مجانية للأبد، وكل باقات المنظومة الإضافية مفتوحة حالياً مجاناً لفترة الإطلاق! وكمان عندك «محفظة الباقات» بتكسب فيها نقاط حقيقية من مسار الترحيب في 3 دقائق ومن دعوة أصحابك، تغطي بيها اشتراكاتك لاحقاً.',
  },
  {
    q: 'إزاي أعمل متجر إلكتروني لمنتجاتي بسرعة؟',
    a: 'بتدخل بباقة المتجر العالمي، تختار سمة من 74 سمة جاهزة، ترفع أول قطعة بصورتها وسعرها — وبيطلعلك رابط مباشر لمتجرك ورابط لكل منتج بيظهر بصورته وسعره لما تبعته على واتساب أو فيسبوك!',
  },
  {
    q: 'إيه الفرق بين شموسة وصقر؟',
    a: 'أنا «شموسة» مديرة أعمالك اليومية: بشرحلك كل خطوة وبوجهك جوه الباقات اللي أنت مشترك فيها بس. أما «صقر الشمساوية» فهو المستشار الهندسي والتسويقي اللي بيحلل صور القطع ويصمملك بوستات إعلانية جاهزة بـ QR متجرك بضغطة واحدة!',
  },
];

const DEMO_THEMES = [
  { name: 'أتيليه الترافرتين (فخار وخزف)', bg: '#F5EFE6', fg: '#1F1B16', accent: '#B45309' },
  { name: 'بوتيك الجلود الفاخرة', bg: '#161210', fg: '#F8F4EE', accent: '#D97706' },
  { name: 'معرض المكرمية الهادئ', bg: '#FAF8F5', fg: '#1E293B', accent: '#059669' },
  { name: 'جاليري الإكسسوارات الملكي', bg: '#0C1427', fg: '#F7F3EA', accent: '#FBBF24' },
];

export const PackageFunnelLandingPage: React.FC<PackageFunnelLandingPageProps> = ({
  funnel: rawFunnel,
  isDarkMode,
  onToggleTheme,
  onStartSignupWithIntent,
  onOpenFreeCalculator,
  onOpenMarket,
  onOpenSuppliersMarket,
  onGoHome,
}) => {
  const funnel = useMemo(() => resolveFunnelWithAdminOverride(rawFunnel), [rawFunnel]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Interactive previews states
  const [demoThemeIdx, setDemoThemeIdx] = useState(0);
  const [miniMaterials, setMiniMaterials] = useState(140);
  const [miniHours, setMiniHours] = useState(2);
  const [falconTab, setFalconTab] = useState<'poster' | 'vision' | 'studio'>('poster');
  const [shamousaMessages, setShamousaMessages] = useState<Array<{ from: 'shamousa' | 'user'; text: string }>>([
    {
      from: 'shamousa',
      text: 'أهلاً بيك في منظومة الشمساوية! أنا شموسة مديرة أعمالك الذكية.. اسألني أي سؤال عن الباقات أو إزاي تبدأ ورشتك ومتجرك في دقيقتين.',
    },
  ]);
  const [shamousaInput, setShamousaInput] = useState('');

  useEffect(() => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    document.title = funnel.ogTitleAr;
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'funnel_view',
      refCode,
    });
  }, [funnel.ogTitleAr, funnel.key, funnel.titleAr]);

  const shareUrl = useMemo(() => {
    if (funnel.kind === 'package' && funnel.packageId) {
      return buildPackageFunnelUrl(funnel.role, funnel.packageId);
    }
    const standaloneKey = funnel.key.replace(/^standalone:/, '') as StandaloneFunnelKey;
    return buildStandaloneFunnelUrl(standaloneKey);
  }, [funnel]);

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
    const text = `${funnel.titleAr}\n${funnel.subheadlineAr}\n${shareUrl}`;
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

  const handlePrimaryStart = () => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    trackAnalyticsEvent({
      targetType: 'funnel',
      targetKey: funnel.key,
      targetLabel: funnel.titleAr,
      eventType: 'funnel_cta_click',
      refCode,
    });
    savePendingFunnelSignupIntent({
      role: funnel.role,
      packageId: funnel.packageId || 'core_free',
      aiChoices: funnel.aiChoices,
      refCode,
      sourceFunnelKey: funnel.key,
    });
    onStartSignupWithIntent(funnel.role);
  };

  const handleAskShamousa = (questionText: string) => {
    const q = questionText.trim();
    if (!q) return;
    const match = SHAMOUSA_PUBLIC_QA.find(
      (item) =>
        item.q === q ||
        q.includes('مجاني') && item.q.includes('مجاني') ||
        q.includes('متجر') && item.q.includes('متجر') ||
        (q.includes('صقر') || q.includes('شموسة')) && item.q.includes('صقر')
    );
    const reply = match
      ? match.a
      : q.includes('تسعير') || q.includes('حاسبة')
      ? 'عندنا حاسبة تسعير مجانية تقدر تجربها دلوقتي فوراً بدون تسجيل، بتحسبلك الخامات والهدر والوقت وهامش الربح وتطلعلك سعر الجملة والقطاعي العادل في ثانية!'
      : q.includes('مورد') || q.includes('جملة') || q.includes('كاشير')
      ? 'للموردين والتجار عندنا 7 باقات متفصّلة: متجر مورد بأسعار الجملة والقطاعي، مخزن مركزي، حسابات وآجل للورش، وكاشير نقاط بيع سريع POS بالباركود!'
      : 'سؤال جميل! منظومة الشمساوية مصممة عشان تبدأ بالباقة اللي محتاجها بس بدون زحمة، وتاخد 100 نقطة مكافأة في محفظة الباقات أول ما تكمل خطواتك الأولى في 3 دقائق. اضغط «فعّل شموسة الآن» وهكمل معاك جوه حسابك خطوة بخطوة!';

    setShamousaMessages((prev) => [
      ...prev,
      { from: 'user', text: q },
      { from: 'shamousa', text: reply },
    ]);
    setShamousaInput('');
  };

  const miniEstimatedCost = Math.round(miniMaterials * 1.1 + miniHours * 50 + 25);
  const miniRetail = Math.ceil((miniEstimatedCost * 1.45) / 5) * 5;
  const activeDemoTheme = DEMO_THEMES[demoThemeIdx] || DEMO_THEMES[0];

  const embedVideoUrl = useMemo(() => {
    const raw = funnel.customVideoUrl?.trim();
    if (!raw) return null;
    const ytMatch = raw.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
    return raw;
  }, [funnel.customVideoUrl]);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF7F0] dark:bg-[#070D1D] text-[#0C1427] dark:text-[#F7F3EA] transition-colors"
    >
      {/* Top Clean Navigation */}
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/90 dark:bg-[#070D1D]/90 backdrop-blur-md border-b border-[#E5DEC9] dark:border-[#1B2B4E]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 text-right cursor-pointer group min-w-0"
          >
            <img
              src="/alshams_falcon_emblem.png"
              alt="منظومة الشمساوية"
              className="w-9 h-9 rounded-xl object-contain bg-[#0C1427] p-1 border border-[#D4CCBC] dark:border-[#22355E] shrink-0"
            />
            <div className="min-w-0">
              <span className="block text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] group-hover:text-[#EA580C] transition truncate">
                منظومة الشمساوية
              </span>
              <span className="block text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                {funnel.shortLabelAr}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                copiedLink
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
              }`}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] transition cursor-pointer"
              title="مشاركة الصفحة"
              aria-label="مشاركة الصفحة"
            >
              <Share2 className="w-4 h-4" />
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="p-2 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                aria-label="تبديل الوضع"
              >
                {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryStart}
              className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black transition cursor-pointer whitespace-nowrap"
            >
              ابدأ الآن
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-14 space-y-12">
        {/* Editorial Hero Split (Asymmetric 7/5 Grid) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#C2410C] dark:text-[#FBBF24]">
              {funnel.role === 'supplier' ? (
                <Truck className="w-4 h-4" />
              ) : (
                <Store className="w-4 h-4" />
              )}
              <span>
                {funnel.role === 'supplier' ? 'مخصّصة للموردين وتجار الخامات' : 'مخصّصة للفنانين وأصحاب الورش'}
              </span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className="text-[#475569] dark:text-[#CBD5E1]">{funnel.shortLabelAr}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-[40px] font-black leading-[1.2] text-[#0C1427] dark:text-[#F7F3EA]">
              {funnel.headlineAr}
            </h1>

            <p className="text-sm sm:text-base text-[#475569] dark:text-[#CBD5E1] leading-relaxed max-w-2xl">
              {funnel.subheadlineAr}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="px-6 py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-black inline-flex items-center gap-2 transition active:scale-[0.99] cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{funnel.ctaLabelAr}</span>
                <ArrowRight className="w-4 h-4 rotate-180" />
              </button>

              <button
                type="button"
                onClick={onOpenFreeCalculator}
                className="px-4 py-3.5 rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-[#EA580C]" />
                <span>جرّب الحاسبة المجانية</span>
              </button>
            </div>

            {funnel.secondaryNoteAr && (
              <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                {funnel.secondaryNoteAr}
              </p>
            )}
          </div>

          {/* Interactive Live Showcase Card (Tailored to the Package!) */}
          <div className="lg:col-span-5">
            {embedVideoUrl ? (
              <div className="rounded-2xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] bg-[#0C1427]">
                {embedVideoUrl.includes('youtube.com/embed') ? (
                  <iframe
                    src={embedVideoUrl}
                    title={funnel.titleAr}
                    className="w-full aspect-video"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video src={embedVideoUrl} controls className="w-full aspect-video object-cover" />
                )}
              </div>
            ) : funnel.interactiveDemoType === 'shamousa' ? (
              <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] overflow-hidden">
                <div className="px-4 py-3 bg-[#0C1427] text-white flex items-center gap-3">
                  <img
                    src="/shamousa_mascot_transparent.png"
                    alt="شموسة"
                    className="w-10 h-10 object-contain shrink-0"
                  />
                  <div>
                    <h2 className="text-sm font-black text-[#FBBF24]">جرّب تتكلم مع شموسة دلوقتي</h2>
                    <p className="text-[11px] text-[#CBD5E1]">ردود فورية بالعامية المصرية بدون تسجيل</p>
                  </div>
                </div>
                <div className="p-4 space-y-3 max-h-72 overflow-y-auto bg-[#FAF7F0] dark:bg-[#091124]">
                  {shamousaMessages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl text-xs font-bold leading-relaxed ${
                        m.from === 'shamousa'
                          ? 'bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] text-[#0C1427] dark:text-[#F7F3EA]'
                          : 'bg-[#EA580C] text-white mr-6'
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}
                </div>
                <div className="p-3 border-t border-[#E5DEC9] dark:border-[#1E2E52] space-y-2.5 bg-white dark:bg-[#0D162E]">
                  <div className="flex flex-wrap gap-1.5">
                    {SHAMOUSA_PUBLIC_QA.slice(0, 3).map((item) => (
                      <button
                        key={item.q}
                        type="button"
                        onClick={() => handleAskShamousa(item.q)}
                        className="px-2.5 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA] cursor-pointer text-right"
                      >
                        {item.q}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAskShamousa(shamousaInput);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={shamousaInput}
                      onChange={(e) => setShamousaInput(e.target.value)}
                      placeholder="اكتب سؤالك لشموسة هنا..."
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold focus:outline-none focus:border-[#EA580C]"
                    />
                    <button
                      type="submit"
                      className="p-2.5 rounded-xl bg-[#EA580C] text-white hover:bg-[#C2410C] transition cursor-pointer"
                      aria-label="إرسال"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            ) : funnel.interactiveDemoType === 'falcon' ? (
              <div className="rounded-2xl bg-[#0C1427] text-[#F7F3EA] border border-[#22355E] p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/falcon_mascot_transparent.png"
                    alt="صقر الشمساوية"
                    className="w-14 h-14 object-contain shrink-0"
                  />
                  <div>
                    <h2 className="text-base font-black text-[#FBBF24]">استوديو صقر الشمساوية AI</h2>
                    <p className="text-xs text-[#CBD5E1]">معاينة تفاعلية لأقوى 3 قدرات في حسابك</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'poster' as const, label: 'صمّم لي بوست' },
                    { id: 'vision' as const, label: 'تسعير بالصورة' },
                    { id: 'studio' as const, label: 'استوديو صقر' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFalconTab(tab.id)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-black transition cursor-pointer ${
                        falconTab === tab.id
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-[#132040] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-[#132040] border border-[#22355E] p-4 space-y-2 text-xs leading-relaxed text-[#E2E8F0]">
                  {falconTab === 'poster' && (
                    <>
                      <p className="font-black text-[#FBBF24]">بوست إعلاني جاهز بـ QR متجرك في 5 ثواني</p>
                      <p>
                        اختار مقاس مربع 1:1 (فيسبوك وإنستجرام) أو طولي 9:16 (ستوري وريلز)، 3 قوالب تجارية فخمة،
                        تصدير HD أو جودة سريعة، وكابشن بيعي مصري جاهز للنسخ.
                      </p>
                    </>
                  )}
                  {falconTab === 'vision' && (
                    <>
                      <p className="font-black text-[#FBBF24]">صوّر قطعتك وخلي صقر يحسب خاماتها</p>
                      <p>
                        ارفع صورة أي قطعة هاند ميد، صقر يقرأ تفاصيلها ويقترحلك قائمة الخامات وتقدير الهدر وسعر البيع
                        المقترح عشان تبدأ صح من أول دقيقة.
                      </p>
                    </>
                  )}
                  {falconTab === 'studio' && (
                    <>
                      <p className="font-black text-[#FBBF24]">استوديو عرض احترافي بدون مصمم</p>
                      <p>
                        تحسين عرض صور منتجاتك وتجهيزها للمتجر والسوشيال ميديا مباشرة من موبايلك بدون برامج معقدة.
                      </p>
                    </>
                  )}
                </div>
              </div>
            ) : funnel.interactiveDemoType === 'storefront' ? (
              <div className="rounded-2xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                    <Palette className="w-4 h-4 text-[#EA580C]" />
                    <span>جرّب تبديل سمات متجرك فوراً</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">74 سمة متاحة</span>
                </div>
                <div
                  className="rounded-xl p-5 border transition-colors duration-300 space-y-3"
                  style={{
                    backgroundColor: activeDemoTheme.bg,
                    color: activeDemoTheme.fg,
                    borderColor: `${activeDemoTheme.accent}55`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black">
                      {funnel.role === 'supplier' ? 'متجر النور لخامات الورش' : 'أتيليه الشمس للإبداع اليدوي'}
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-lg text-[10px] font-black text-white"
                      style={{ backgroundColor: activeDemoTheme.accent }}
                    >
                      اطلب الآن
                    </span>
                  </div>
                  <p className="text-[11px] opacity-80 leading-relaxed">
                    {activeDemoTheme.name} — رابط فرعي مباشر + كود QR + ظهور بصورة كل منتج على واتساب وفيسبوك.
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-lg p-2.5 border border-current/15 text-[11px] font-bold">
                      <div>منتج يدوي مميز</div>
                      <div className="font-mono font-black mt-1" style={{ color: activeDemoTheme.accent }}>
                        450 ج.م
                      </div>
                    </div>
                    <div className="rounded-lg p-2.5 border border-current/15 text-[11px] font-bold">
                      <div>إصدار خاص</div>
                      <div className="font-mono font-black mt-1" style={{ color: activeDemoTheme.accent }}>
                        620 ج.م
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_THEMES.map((th, idx) => (
                    <button
                      key={th.name}
                      type="button"
                      onClick={() => setDemoThemeIdx(idx)}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold text-right truncate transition cursor-pointer ${
                        demoThemeIdx === idx
                          ? 'bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] border-transparent'
                          : 'bg-[#FAF7F0] dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E]'
                      }`}
                    >
                      {th.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : funnel.interactiveDemoType === 'calculator' ? (
              <div className="rounded-2xl bg-[#0C1427] text-[#F7F3EA] border border-[#22355E] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#FBBF24]">معاينة سريعة لحاسبة التسعير</span>
                  <button
                    type="button"
                    onClick={onOpenFreeCalculator}
                    className="text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                  >
                    فتح الحاسبة الكاملة ↗
                  </button>
                </div>
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>تكلفة الخامات</span>
                      <span className="font-mono text-[#FBBF24]">{miniMaterials} ج.م</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={800}
                      step={10}
                      value={miniMaterials}
                      onChange={(e) => setMiniMaterials(Number(e.target.value))}
                      className="w-full accent-[#EA580C] cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>ساعات الشغل اليدوي</span>
                      <span className="font-mono text-[#FBBF24]">{miniHours} ساعة</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={12}
                      step={0.5}
                      value={miniHours}
                      onChange={(e) => setMiniHours(Number(e.target.value))}
                      className="w-full accent-[#EA580C] cursor-pointer"
                    />
                  </label>
                </div>
                <div className="rounded-xl bg-[#132040] border border-[#22355E] p-3.5 flex items-center justify-between">
                  <div>
                    <span className="block text-[11px] text-[#94A3B8]">السعر العادل المقترح</span>
                    <span className="text-xs text-[#CBD5E1]">تكلفة شاملة الهدر: {miniEstimatedCost} ج.م</span>
                  </div>
                  <span className="text-2xl font-mono font-black text-[#FBBF24]">
                    {miniRetail} ج.م
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] bg-[#0C1427]">
                <img
                  src={funnel.defaultImageUrl || '/og-image.jpg'}
                  alt={funnel.titleAr}
                  className="w-full aspect-[16/10] object-cover"
                />
                <div className="p-4 border-t border-[#1E2E52] flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                  <span className="font-black text-[#FBBF24] truncate">{funnel.shortLabelAr}</span>
                  <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
                    {getPublicAppOrigin().replace(/^https?:\/\//, '')}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Story & Problem/Solution Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-t border-[#E5DEC9] dark:border-[#1B2B4E] pt-10">
          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-lg sm:text-xl font-black text-[#0C1427] dark:text-[#F7F3EA]">
              ليه عملنا «{funnel.shortLabelAr}» بشكل مستقل؟
            </h2>
            <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-loose">
              {funnel.storyAr}
            </p>
            {funnel.problemPointsAr.length > 0 && (
              <div className="pt-2 space-y-2">
                <p className="text-xs font-black text-[#C2410C] dark:text-[#FBBF24]">
                  بتحل لك المشاكل دي من أول يوم:
                </p>
                <ul className="space-y-2">
                  {funnel.problemPointsAr.map((pt, i) => (
                    <li
                      key={i}
                      className="text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] flex items-start gap-2 leading-relaxed"
                    >
                      <span className="text-[#EA580C] font-black mt-0.5">—</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0D162E] border border-[#E5DEC9] dark:border-[#1E2E52] p-6 space-y-4">
            <h3 className="text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
              إيه اللي هيتفتحلك فوراً أول ما تبدأ؟
            </h3>
            <ul className="space-y-3">
              {funnel.highlightsAr.map((h, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#E2E8F0] leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
            <div className="pt-3 border-t border-[#ECE6D9] dark:border-[#1B2B4E] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-bold">
                مفيش زحمة ولا شاشات بيع — الباقة بتتفعل وتبدأ شغلك على طول.
              </div>
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="px-5 py-2.5 rounded-xl bg-[#0C1427] dark:bg-[#F59E0B] text-white dark:text-[#0C1427] text-xs font-black hover:opacity-95 transition cursor-pointer whitespace-nowrap"
              >
                {funnel.ctaLabelAr}
              </button>
            </div>
          </div>
        </section>

        {/* Quiet Footer Strip to Explore Markets & Platform */}
        <footer className="border-t border-[#E5DEC9] dark:border-[#1B2B4E] pt-8 pb-4 flex flex-wrap items-center justify-between gap-4 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
          <span>منظومة الشمساوية — فصّل اشتراكك بمزاجك على قد احتياجك</span>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={onOpenFreeCalculator} className="hover:text-[#EA580C] cursor-pointer">
              الحاسبة المجانية
            </button>
            <button type="button" onClick={onOpenMarket} className="hover:text-[#EA580C] cursor-pointer">
              سوق الشمساوية
            </button>
            <button type="button" onClick={onOpenSuppliersMarket} className="hover:text-[#EA580C] cursor-pointer">
              سوق الموردين
            </button>
            <button type="button" onClick={onGoHome} className="hover:text-[#EA580C] cursor-pointer">
              الصفحة الرئيسية
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};
