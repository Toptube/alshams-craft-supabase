import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  LandingSectionFilter,
  LandingShamousaOption,
  LandingVisitorLevel,
  LandingVisitorRole,
  buildLandingWelcomeReply,
  getLandingTopicById,
  handleLandingLevelSelected,
  handleLandingRoleSelected,
  processLandingShamousaMessage,
  saveLandingVisitorSuggestionLocal,
} from '../../services/shamousaLandingEngine';
import { normalizeArabicKnowledgeText } from '../../services/shamousaKnowledgeStore';
import { tryAnswerPageAwarenessQuestion } from '../../services/shamousaPageContext';
import { playButtonClickSound, playSuccessSound } from '../../lib/sounds';
import { DraggableShamosa } from '../ai/DraggableShamosa';
import { ShamousaMascotAvatar, ShamousaMascotFull } from '../brand/BrandAssets';

export interface ShamousaFunnelContext {
  key: string;
  titleAr: string;
  shortLabelAr: string;
  role: 'artisan' | 'supplier';
  packageId?: string;
  ctaLabelAr: string;
  subheadlineAr: string;
  highlightsAr: string[];
  storyAr: string;
  problemPointsAr: string[];
}

interface LandingChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  options?: LandingShamousaOption[];
  extraLinks?: Array<{ label: string; path?: string; action?: 'signup_current' }>;
}

interface ShamousaLandingWidgetProps {
  activeFilter: LandingSectionFilter | null;
  onApplyFilter: (filter: LandingSectionFilter | null) => void;
  onNavigateAction: (action: LandingSectionFilter['recommendedCtaAction']) => void;
  isPreview?: boolean;
  /** Optional dedicated funnel context so Shamousa knows WHICH exact link the visitor arrived from */
  funnelContext?: ShamousaFunnelContext;
  /** Optional callback to navigate to another package funnel landing page when Shamousa recommends it */
  onNavigateFunnelPath?: (path: string) => void;
  /** Optional callback to trigger signup directly for the current funnel's package */
  onStartCurrentFunnelSignup?: () => void;
}

const FUNNEL_RECOMMENDATION_MAP: Array<{
  keywords: string[];
  titleAr: string;
  path: string;
  reasonAr: string;
}> = [
  {
    keywords: ['متجر', 'سمة', 'سمات', 'ثيم', 'رابط', 'كتالوج', 'معرض', 'كوبون', 'بانر', 'اونلاين', 'أونلاين'],
    titleAr: 'باقة المتجر العالمي والكتالوج (74 سمة)',
    path: '/go/artisan/store',
    reasonAr: 'بتعملك متجر إلكتروني احترافي باسم ورشتك ورابط مباشر لكل منتج وكوبونات خصم في دقائق.',
  },
  {
    keywords: ['تسعير', 'سعر', 'تكلفة', 'تكاليف', 'هدر', 'هامش', 'ربح', 'حاسبة', 'جملة', 'قطاعي'],
    titleAr: 'حاسبة التسعير والتكاليف الذكية',
    path: '/free-calculator',
    reasonAr: 'بتحسبلك الخامات والهدر وساعات الشغل وتطلعلك سعر البيع الصحيح عشان متخسرش في أي قطعة.',
  },
  {
    keywords: ['مخزن', 'مخازن', 'خامات', 'خامة', 'جرد', 'نواقص', 'مشتريات', 'كراتين', 'بكر'],
    titleAr: 'باقة المخازن الذكية والمشتريات',
    path: '/go/artisan/inventory',
    reasonAr: 'بتراقبلك الخامات وتنبهك قبل ما أي خامة تخلص وتسجل فواتير المشتريات بانتظام.',
  },
  {
    keywords: ['خزنة', 'خزائن', 'حسابات', 'كاش', 'انستاباي', 'إنستاباي', 'فودافون', 'مصروفات', 'آجل', 'ديون', 'ملخص'],
    titleAr: 'باقة الخزائن والمالية الذكية',
    path: '/go/artisan/finance',
    reasonAr: 'بتفصل حسابات الورشة عن جيبك الشخصي وتديك «هلخصهالك» لصافي ربحك يوم بيوم.',
  },
  {
    keywords: ['عمال', 'صنايعية', 'مرتبات', 'يوميات', 'سلف', 'حضور', 'فريق', 'موظفين'],
    titleAr: 'باقة إدارة الصنايعية واليوميات',
    path: '/go/artisan/team',
    reasonAr: 'بتحسبلك حضور ويوميات وسلف ومستحقات كل صنايعي في الورشة بضغطة واحدة.',
  },
  {
    keywords: ['كاشير', 'باركود', 'نقطة بيع', 'فروع', 'محل خامات', 'pos'],
    titleAr: 'باقة كاشير الباركود ونقاط البيع للموردين',
    path: '/go/supplier/pos',
    reasonAr: 'بتطبع فواتير سريعة بالباركود وتقفل الوردية وتربط كل فروع محلك ببعضها.',
  },
  {
    keywords: ['مورد', 'تاجر خامات', 'مستلزمات', 'سوق الموردين'],
    titleAr: 'متجر الموردين والبيع للورش B2B',
    path: '/go/supplier/store',
    reasonAr: 'بتعرض خاماتك قدام آلاف الورش والحرفيين وتستقبل طلبات الجملة مباشرة.',
  },
  {
    keywords: ['صقر', 'بوست', 'إعلان', 'اعلان', 'تصميم', 'تصوير', 'سوشيال', 'فيسبوك', 'انستجرام', 'ذكاء'],
    titleAr: 'صقر الشمساوية واستوديو تصميم البوستات',
    path: '/go/falcon',
    reasonAr: 'بيصمملك بوستات إعلانية احترافية لمنتجاتك بـ QR متجرك ويحلللك صور القطع وتكلفتها.',
  },
  {
    keywords: ['مبتدئ', 'بداية', 'لسه ببدأ', 'ببلاش', 'مجاني', 'بدايه', 'عيلة', 'مجتمع', 'صفحة شخصية'],
    titleAr: 'الباقة الأساسية المجانية للأبد',
    path: '/go/artisan/start',
    reasonAr: 'ممتازة جداً كبداية! بتعملك صفحتك الشخصية ومعرض أعمالك وتدخلك عيلة الشمساوية مجاناً للأبد.',
  },
];

function renderLandingText(text: string) {
  return text.split('\n').map((line, idx) => (
    <p key={idx} className={idx > 0 ? 'mt-1' : ''}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-black text-[#0C1427] dark:text-[#FBBF24]">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </p>
  ));
}

function buildFunnelInitialMessage(ctx: ShamousaFunnelContext): LandingChatMessage {
  const roleWord = ctx.role === 'supplier' ? 'كمورد خامات' : 'كفنان أو صاحب ورشة';
  return {
    id: `funnel_w0_${ctx.key}`,
    role: 'assistant',
    text:
      `يا أهلاً بيك ونوّرت **${ctx.titleAr}** ☀️\n` +
      `أنا **شموسة** مرشدتك الذكية في منظومة الشمساوية. شايفة إنك دخلت هنا عشان تتعرف على **${ctx.shortLabelAr}** (${roleWord}).\n` +
      `قولّي شغلك إيه دلوقتي أو اسألني أي سؤال عن الباقة دي — أو حتى عن أي باقة تانية في المنظومة — وهقولك بالظبط إيه أنسب خطوة تبدأ بيها!`,
    options: [
      { id: 'f_inside', label: 'إيه اللي جوه الباقة دي؟ ✨', action: 'ask_topic', payload: '__funnel_inside__' },
      { id: 'f_fit', label: 'هل مناسبة ليا كبداية؟ 🎯', action: 'ask_topic', payload: '__funnel_fit__' },
      { id: 'f_how', label: 'إزاي أشترك وأبدأ فيها؟ 🚀', action: 'ask_topic', payload: '__funnel_start__' },
      { id: 'f_other', label: 'عرّفيني باقي المنظومة ☀️', action: 'ask_topic', payload: '__funnel_platform__' },
    ],
  };
}

function buildFunnelCustomReply(
  rawQuery: string,
  ctx: ShamousaFunnelContext
): LandingChatMessage | null {
  const norm = normalizeArabicKnowledgeText(rawQuery);

  // 1) Questions specifically asking what's inside THIS package
  if (
    /جوه|محتو|تعمل ايه|بتعمل ايه|مميزات|فايدتها|فايدت|شرح الباقة|اشرحيلي الباقة|تفاصيل الباقة/.test(norm)
  ) {
    const bullets = ctx.highlightsAr.slice(0, 4).map((h) => `• ${h}`).join('\n');
    return {
      id: `a_f_in_${Date.now()}`,
      role: 'assistant',
      text:
        `من عيوني ☀️ **${ctx.titleAr}** معمولالك مخصوص عشان تريّحك وتنظم شغلك:\n\n${bullets}\n\n` +
        `وبالمناسبة الباقة مفتوحة **مجاناً بالكامل حالياً بمناسبة الإطلاق**، وتقدر تبدأ فيها في أقل من دقيقتين!`,
      options: [
        { id: 'f_fit2', label: 'هل مناسبة ليا كبداية؟ 🎯', action: 'ask_topic', payload: '__funnel_fit__' },
        { id: 'f_other2', label: 'إيه الباقات التانية؟ ☀️', action: 'ask_topic', payload: '__funnel_platform__' },
      ],
      extraLinks: [{ label: `${ctx.ctaLabelAr} 🚀`, action: 'signup_current' }],
    };
  }

  // 2) Suitability / Beginner / Pricing / Cost questions
  if (
    /مناسب|مبتد|بدايه|بداية|لسه ببدا|لسه ببدأ|انسب|اختار|بكام|سعر الاشتراك|مجاني|ببلاش|فلوس|اشتراك/.test(norm)
  ) {
    const isStarter = ctx.packageId === 'core_free';
    const advice = isStarter
      ? `آه طبعاً! **${ctx.shortLabelAr}** هي أنسب بداية في الدنيا لإنها **مجانية للأبد**، بتجهزلك صفحتك الشخصية ومعرض أعمالك وتدخلك عيلة الشمساوية بدون أي التزام.`
      : `آه يا فندم! **${ctx.shortLabelAr}** مناسبة جداً ليك سواء لسه بتبدأ أو عندك شغل شغال، لإنك **بتفصّل اشتراكك على قد احتياجك بس** ومش بتتشتت بأقسام مش محتاجها. وكمان بمناسبة الإطلاق الباقة مفتوحة **مجاناً لفترة محدودة** ومعاها الباقة الأساسية هدية للأبد!`;
    return {
      id: `a_f_fit_${Date.now()}`,
      role: 'assistant',
      text:
        `${advice}\n\n` +
        `ولو حابب تعرف أكتر: أول ما تسجّل، الباقة دي بتتفعل على حسابك تلقائياً وتقدر تضيف أي باقة تانية في أي وقت بضغطة زر.`,
      options: [
        { id: 'f_how2', label: 'إزاي أبدأ فيها دلوقتي؟ 🚀', action: 'ask_topic', payload: '__funnel_start__' },
        { id: 'f_other3', label: 'لو عايز باقة تانية؟', action: 'ask_topic', payload: '__funnel_platform__' },
      ],
      extraLinks: [{ label: `ابدأ في ${ctx.shortLabelAr} الآن ✨`, action: 'signup_current' }],
    };
  }

  // 3) Check if visitor is asking about another specific capability/package -> guide them warmly!
  for (const rec of FUNNEL_RECOMMENDATION_MAP) {
    if (rec.keywords.some((kw) => norm.includes(normalizeArabicKnowledgeText(kw)))) {
      const targetPath =
        ctx.role === 'supplier' && rec.path.startsWith('/go/artisan/')
          ? rec.path.replace('/go/artisan/', '/go/supplier/')
          : rec.path;
      const isSameAsCurrent =
        (ctx.key === 'standalone:free_calculator' && targetPath === '/free-calculator') ||
        (ctx.key === 'standalone:falcon' && targetPath === '/go/falcon') ||
        (ctx.packageId === 'storefront_catalog' && targetPath.endsWith('/store')) ||
        (ctx.packageId === 'core_free' && targetPath.endsWith('/start')) ||
        (ctx.packageId === 'inventory_purchases' && targetPath.endsWith('/inventory')) ||
        (ctx.packageId === 'finance_crm' && targetPath.endsWith('/finance')) ||
        (ctx.packageId === 'hr_pos_branches' && (targetPath.endsWith('/team') || targetPath.endsWith('/pos')));

      if (isSameAsCurrent) {
        return {
          id: `a_f_same_${Date.now()}`,
          role: 'assistant',
          text:
            `أنت أصلاً في المكان الصح بالظبط! ☀️ **${ctx.titleAr}** هي اللي بتعملك ده:\n${rec.reasonAr}\n\n` +
            `تقدر تجرب المعاينة التفاعلية اللي قدامك على الصفحة دلوقتي، ولما تعجبك دوس على زر التفعيل وهتلاقيها جاهزة جوه حسابك فوراً!`,
          extraLinks: [{ label: `${ctx.ctaLabelAr} 🚀`, action: 'signup_current' }],
        };
      }

      return {
        id: `a_f_rec_${Date.now()}`,
        role: 'assistant',
        text:
          `آه يا فندم، الكلام ده ممتاز! يبقى أنت هتستفيد جداً من **${rec.titleAr}** ☀️\n` +
          `${rec.reasonAr}\n\n` +
          `ودي تقدر تشوف صفحتها المخصصة دلوقتي، أو تشترك في **${ctx.shortLabelAr}** وتضيفها معاها جوه حسابك عادي جداً!`,
        extraLinks: [
          { label: `افتح صفحة ${rec.titleAr} 👀`, path: targetPath },
          { label: `سجّل وفعّل ${ctx.shortLabelAr} 🚀`, action: 'signup_current' },
        ],
      };
    }
  }

  return null;
}

export const ShamousaLandingWidget: React.FC<ShamousaLandingWidgetProps> = ({
  activeFilter,
  onApplyFilter,
  onNavigateAction,
  isPreview = false,
  funnelContext,
  onNavigateFunnelPath,
  onStartCurrentFunnelSignup,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showGreetingBubble, setShowGreetingBubble] = useState(true);
  const [orbitNonce, setOrbitNonce] = useState(0);
  const [visitorRole, setVisitorRole] = useState<LandingVisitorRole | undefined>(
    funnelContext?.role
  );
  const [awaitingSuggestionFor, setAwaitingSuggestionFor] = useState<string | null>(null);
  const [inputVal, setInputVal] = useState('');
  const [messages, setMessages] = useState<LandingChatMessage[]>(() => {
    if (funnelContext) {
      return [buildFunnelInitialMessage(funnelContext)];
    }
    const w = buildLandingWelcomeReply();
    return [{ id: 'land_w0', role: 'assistant', text: w.text, options: w.options }];
  });

  const endRef = useRef<HTMLDivElement>(null);

  // Reset Shamousa welcome greeting whenever the visitor switches to a different funnel landing page
  useEffect(() => {
    if (!funnelContext) return;
    setVisitorRole(funnelContext.role);
    setMessages([buildFunnelInitialMessage(funnelContext)]);
    setShowGreetingBubble(true);
  }, [funnelContext?.key]);

  useEffect(() => {
    if (isPreview) return;
    try {
      const doneKey = funnelContext
        ? `shamousa_funnel_orbit_${funnelContext.key}`
        : 'shamousa_landing_intro_orbit_v1';
      if (!sessionStorage.getItem(doneKey)) {
        const t = window.setTimeout(() => {
          sessionStorage.setItem(doneKey, '1');
          setOrbitNonce(Date.now());
        }, 1200);
        return () => window.clearTimeout(t);
      }
    } catch {}
  }, [isPreview, funnelContext?.key]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [messages, isOpen]);

  if (isPreview) return null;

  const submitVisitorSuggestionToServer = (originalQuestion: string, suggestionText: string) => {
    saveLandingVisitorSuggestionLocal(originalQuestion, suggestionText, visitorRole);
    fetch('/api/public/shamousa/landing-suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalQuestion,
        suggestionText,
        visitorRole: visitorRole || funnelContext?.role || 'visitor',
      }),
    }).catch(() => {});
  };

  const applyFilterAndScroll = (filter: LandingSectionFilter) => {
    onApplyFilter(filter);
    playSuccessSound();
    setTimeout(() => {
      const el = document.getElementById(filter.scrollToSectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const handleOptionClick = (opt: LandingShamousaOption) => {
    playButtonClickSound();

    // Funnel-specific quick buttons
    if (funnelContext && opt.action === 'ask_topic' && opt.payload?.startsWith('__funnel_')) {
      const code = opt.payload;
      if (code === '__funnel_inside__') {
        const bullets = funnelContext.highlightsAr.slice(0, 5).map((h) => `• ${h}`).join('\n');
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: opt.label },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            text: `تعالى أقولك ببساطة إيه اللي هتلاقيه جوه **${funnelContext.titleAr}** ☀️:\n\n${bullets}\n\nيعني باختصار: ${funnelContext.subheadlineAr}`,
            options: [
              { id: 'f_fit_a', label: 'هل مناسبة ليا كبداية؟ 🎯', action: 'ask_topic', payload: '__funnel_fit__' },
              { id: 'f_start_a', label: 'إزاي أبدأ فيها؟ 🚀', action: 'ask_topic', payload: '__funnel_start__' },
            ],
            extraLinks: [{ label: `${funnelContext.ctaLabelAr} ✨`, action: 'signup_current' }],
          },
        ]);
        return;
      }
      if (code === '__funnel_fit__') {
        const custom = buildFunnelCustomReply('هل مناسبة ليا كبداية', funnelContext);
        if (custom) {
          setMessages((prev) => [
            ...prev,
            { id: `u_${Date.now()}`, role: 'user', text: opt.label },
            custom,
          ]);
        }
        return;
      }
      if (code === '__funnel_start__') {
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: opt.label },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            text:
              `الموضوع أسهل مما تتخيل في 3 خطوات بس ☀️:\n` +
              `1️⃣ بتدوس على زر **«${funnelContext.ctaLabelAr}»** وتعمل حسابك المجاني في دقيقة.\n` +
              `2️⃣ المنظومة بتجهزلك **${funnelContext.shortLabelAr}** مفتوحة على حسابك تلقائياً.\n` +
              `3️⃣ بتلاقيني أنا **شموسة** مستنياك جوه أمشي معاك خطوة بخطوة في أول 3 دقائق وتكسب نقط هدية في محفظتك!`,
            extraLinks: [{ label: `${funnelContext.ctaLabelAr} 🚀`, action: 'signup_current' }],
          },
        ]);
        return;
      }
      if (code === '__funnel_platform__') {
        const prefix = funnelContext.role === 'supplier' ? '/go/supplier' : '/go/artisan';
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: opt.label },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            text:
              `منظومة **الشمساوية** مقسمة لباقات مرنة عشان تختار اللي يناسب شغلك بس ☀️:\n` +
              `• **المتجر العالمي (74 سمة)** عشان تبيع أونلاين بمتجر خاص بيك.\n` +
              `• **حاسبة التسعير والتكاليف** عشان تسعّر صح ومتخسرش.\n` +
              `• **المخازن والخزائن والمالية** عشان تنظم خاماتك وأرباحك.\n` +
              `• **صقر وشموسة** للذكاء الاصطناعي وتصميم البوستات.\n\n` +
              `اكتبلي بس أنت محتاج إيه في شغلك وأنا أرشحلك أنسب باقة!`,
            extraLinks: [
              { label: 'باقة المتجر (74 سمة) 🏪', path: `${prefix}/store` },
              { label: 'حاسبة التسعير المجانية 🧮', path: '/free-calculator' },
              { label: 'استوديو صقر للبوستات 🦅', path: '/go/falcon' },
            ],
          },
        ]);
        return;
      }
    }

    if (opt.action === 'navigate' && opt.payload) {
      onNavigateAction(opt.payload as LandingSectionFilter['recommendedCtaAction']);
      return;
    }

    if (opt.action === 'clear_filter') {
      onApplyFilter(null);
      setAwaitingSuggestionFor(null);
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', text: opt.label },
        {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text: funnelContext
            ? `تحت أمرك يا فندم ☀️ اسألني أي سؤال عن **${funnelContext.shortLabelAr}** أو أي جزء تاني في منظومة الشمساوية!`
            : 'تمام يا فندم ☀️ رجّعتلك صفحة الهبوط كاملة! تحب تسألني عن أي جزء تاني في المنظومة؟',
          options: funnelContext
            ? buildFunnelInitialMessage(funnelContext).options
            : buildLandingWelcomeReply().options,
        },
      ]);
      return;
    }

    if (opt.action === 'select_role' && opt.payload) {
      const r = opt.payload as LandingVisitorRole;
      setVisitorRole(r);
      const reply = handleLandingRoleSelected(r);
      if (!funnelContext && reply.filterToApply) applyFilterAndScroll(reply.filterToApply);
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', text: opt.label },
        { id: `a_${Date.now() + 1}`, role: 'assistant', text: reply.text, options: reply.options },
      ]);
      return;
    }

    if (opt.action === 'select_level' && opt.payload) {
      const [r, lvl] = opt.payload.split('|') as [LandingVisitorRole, LandingVisitorLevel];
      setVisitorRole(r);
      const reply = handleLandingLevelSelected(r, lvl);
      if (!funnelContext && reply.filterToApply) applyFilterAndScroll(reply.filterToApply);
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', text: opt.label },
        { id: `a_${Date.now() + 1}`, role: 'assistant', text: reply.text, options: reply.options },
      ]);
      return;
    }

    if (opt.action === 'ask_topic' && opt.payload) {
      const topic = getLandingTopicById(opt.payload);
      if (topic) {
        setAwaitingSuggestionFor(null);
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: opt.label },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            text: funnelContext
              ? `${topic.answerAr}\n\nلو حابب تبدأ دلوقتي، تقدر تسجّل وتفعّل **${funnelContext.shortLabelAr}** أو أي باقة تحبها مجاناً!`
              : `${topic.answerAr}\n\nتحب أفلترلك الشاشة على القسم ده دلوقتي؟`,
            options: funnelContext
              ? [
                  { id: `nav_${topic.id}`, label: topic.ctaLabelAr, action: 'navigate', payload: topic.ctaAction },
                ]
              : [
                  { id: `af_${topic.id}`, label: 'اعرضلي القسم ده على الشاشة 👀', action: 'apply_filter', payload: topic.id },
                  { id: `nav_${topic.id}`, label: topic.ctaLabelAr, action: 'navigate', payload: topic.ctaAction },
                  { id: `all_${topic.id}`, label: 'عرض الصفحة كاملة ☀️', action: 'clear_filter' },
                ],
          },
        ]);
      }
      return;
    }

    if (opt.action === 'apply_filter' && opt.payload) {
      const topic = getLandingTopicById(opt.payload);
      if (topic) {
        if (!funnelContext) {
          applyFilterAndScroll({
            id: `topic_${topic.id}`,
            role: visitorRole,
            labelAr: `تركيز الصفحة على: ${topic.titleAr}`,
            scrollToSectionId: topic.scrollToSectionId,
            visibleSectionIds: topic.visibleSectionIds,
            recommendedCtaAction: topic.ctaAction,
            recommendedCtaLabelAr: topic.ctaLabelAr,
          });
        }
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: opt.label },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            text: `تم يا فندم ☀️ فلترتلك الشاشة على **${topic.titleAr}** مباشرة قدامك! وتقدر تلغي الفلتر من الشريط العلوي في أي وقت.`,
            options: [
              { id: `n2_${topic.id}`, label: topic.ctaLabelAr, action: 'navigate', payload: topic.ctaAction },
              { id: `c2_${topic.id}`, label: 'إلغاء الفلتر / عرض الكل', action: 'clear_filter' },
            ],
          },
        ]);
      }
      return;
    }

    if (opt.action === 'not_what_i_meant') {
      const origQ = opt.payload || 'مقترح زائر من صفحة الهبوط';
      setAwaitingSuggestionFor(origQ);
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', text: opt.label },
        {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text:
            `تحت أمرك يا فندم ☀️ اكتبلي مقترحك أو الميزة اللي تحب نضيفها في منظومة الشمساوية، وهوصّله فوراً لإدارة الشمساوية (السوبر أدمن)!`,
          options: [{ id: 'cancel_sug', label: 'إلغاء والرجوع للأقسام ☀️', action: 'clear_filter' }],
        },
      ]);
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed) return;
    setInputVal('');
    playButtonClickSound();

    // 0) Live Page & Route Awareness FIRST (never deflects "إحنا فين / أنهي صفحة / فيها إيه / فين صفحة كذا")
    const livePageReply = tryAnswerPageAwarenessQuestion(trimmed, { funnelContext });
    if (livePageReply) {
      setAwaitingSuggestionFor(null);
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', text: trimmed },
        {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text: livePageReply.text,
          extraLinks: livePageReply.extraLinks,
        },
      ]);
      return;
    }

    // First check funnel-aware recommendation engine if on a dedicated package landing page
    if (funnelContext && !awaitingSuggestionFor) {
      const customFunnelMsg = buildFunnelCustomReply(trimmed, funnelContext);
      if (customFunnelMsg) {
        setMessages((prev) => [
          ...prev,
          { id: `u_${Date.now()}`, role: 'user', text: trimmed },
          customFunnelMsg,
        ]);
        return;
      }
    }

    const reply = processLandingShamousaMessage({
      rawQuery: trimmed,
      awaitingSuggestionFor,
      visitorRole: visitorRole || funnelContext?.role,
    });

    if (reply.capturedSuggestionText) {
      submitVisitorSuggestionToServer(
        awaitingSuggestionFor || 'مقترح مباشر من زائر صفحة الهبوط',
        reply.capturedSuggestionText
      );
      setAwaitingSuggestionFor(null);
      playSuccessSound();
    } else if (reply.awaitingVisitorSuggestionFor) {
      setAwaitingSuggestionFor(reply.awaitingVisitorSuggestionFor);
    } else {
      setAwaitingSuggestionFor(null);
    }

    if (!funnelContext) {
      if (reply.clearFilter) onApplyFilter(null);
      else if (reply.filterToApply) applyFilterAndScroll(reply.filterToApply);
    }

    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: trimmed },
      {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        text: reply.text,
        options: funnelContext
          ? reply.options.filter((o) => o.action !== 'apply_filter')
          : reply.options,
        extraLinks: funnelContext
          ? [{ label: `${funnelContext.ctaLabelAr} 🚀`, action: 'signup_current' }]
          : undefined,
      },
    ]);
  };

  return (
    <>
      {/* First-Minute Welcome Speech Bubble above Shamousa (Dismissible) */}
      {!isOpen && showGreetingBubble && (
        <div
          className="fixed bottom-24 left-4 z-[94] max-w-[270px] rounded-2xl border border-[#EA580C]/40 bg-white/95 dark:bg-[#0D162E]/95 backdrop-blur-md shadow-xl p-3 text-right"
          dir="rtl"
        >
          <button
            type="button"
            onClick={() => setShowGreetingBubble(false)}
            className="absolute top-2 left-2 p-1 rounded-md text-[#94A3B8] hover:text-[#0C1427] dark:hover:text-white cursor-pointer"
            aria-label="إخفاء الترحيب"
          >
            <X className="w-3 h-3" />
          </button>
          <p className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] pl-5">
            أهلاً بيك! أنا <span className="text-[#EA580C] dark:text-[#FBBF24]">شموسة</span> ☀️
          </p>
          <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] mt-1 leading-snug">
            {funnelContext
              ? `محتار لو «${funnelContext.shortLabelAr}» مناسبة لشغلك ولا محتاج باقة تانية؟ اسألني وهقولك الأنسب ليك بالظبط!`
              : 'اسألني في أي حاجة عن التكاليف أو التسويق أو سوق الشمساوية أو الموردين — سريعة وذكية، شغالة معاك أونلاين وأوفلاين بخصوصية تامة!'}
          </p>
          <button
            type="button"
            onClick={() => {
              playButtonClickSound();
              setShowGreetingBubble(false);
              setIsOpen(true);
            }}
            className="mt-2 w-full px-3 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black cursor-pointer"
          >
            كلّم شموسة دلوقتي ✨
          </button>
        </div>
      )}

      {/* Real Animated Draggable Shamousa Character (Matching Studio Identity, 100% Offline) */}
      {!isOpen && (
        <DraggableShamosa
          storageKey="shamousa_landing_fab_pos"
          orbitTriggerNonce={orbitNonce}
          isGlowingAlert={Boolean(activeFilter) || showGreetingBubble}
          onClick={() => {
            playButtonClickSound();
            setShowGreetingBubble(false);
            setIsOpen(true);
          }}
        >
          <div
            className="relative group flex flex-col items-center"
            title="اضغط للتحدث مع شموسة — مرشدة الشمساوية الذكية"
          >
            <div className="w-12 h-14 sm:w-14 sm:h-16 relative transition-transform group-hover:scale-110">
              <ShamousaMascotFull height="100%" />
            </div>
            <span className="-mt-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-wide bg-[#0B1739]/90 text-amber-300 border border-amber-400/40 shadow-md backdrop-blur-sm whitespace-nowrap">
              شموسة
            </span>
          </div>
        </DraggableShamosa>
      )}

      {/* Interactive Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-4 left-4 z-[95] flex flex-col items-start gap-2" dir="rtl">
          <div className="w-[calc(100vw-2rem)] sm:w-[395px] max-h-[78vh] rounded-3xl border border-[#D4CCBC] dark:border-[#243968] bg-[#FAF7F0] dark:bg-[#0A1124] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-gradient-to-l from-[#0C1427] via-[#132040] to-[#1D3263] text-white flex items-center justify-between gap-2 shrink-0 border-b border-amber-400/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShamousaMascotAvatar size="sm" statusDot />
                <div className="min-w-0">
                  <h3 className="text-sm font-black leading-tight text-amber-300 truncate">
                    شموسة
                  </h3>
                  <p className="text-[10px] text-slate-300 truncate">
                    {funnelContext
                      ? `مرشدتك لـ ${funnelContext.shortLabelAr} وباقي المنظومة`
                      : 'مرشدة الشمساوية · خصوصية تامة · أونلاين وأوفلاين'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeFilter && !funnelContext && (
                  <button
                    type="button"
                    onClick={() => onApplyFilter(null)}
                    className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    title="إلغاء الفلتر"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>الكل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1.5 ${m.role === 'user' ? 'items-start' : 'items-end'}`}
                >
                  <div className={`flex items-end gap-1.5 max-w-[95%] ${m.role === 'user' ? '' : 'flex-row-reverse'}`}>
                    {m.role === 'assistant' && (
                      <div className="shrink-0 mb-0.5">
                        <ShamousaMascotAvatar size="xs" statusDot={false} />
                      </div>
                    )}
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[#0C1427] dark:bg-[#EA580C] text-white rounded-tr-sm'
                          : 'bg-white dark:bg-[#132040] border border-[#E5DEC9] dark:border-[#243968] text-[#0C1427] dark:text-[#F7F3EA] rounded-tl-sm'
                      }`}
                    >
                      {renderLandingText(m.text)}
                    </div>
                  </div>

                  {((m.options && m.options.length > 0) || (m.extraLinks && m.extraLinks.length > 0)) && (
                    <div className="flex flex-wrap gap-1.5 max-w-[95%]">
                      {m.options?.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleOptionClick(opt)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer ${
                            opt.action === 'navigate'
                              ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-xs'
                              : 'bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#2B4378] text-[#0C1427] dark:text-[#F7F3EA] hover:border-[#EA580C]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      {m.extraLinks?.map((lnk, idx) => (
                        <button
                          key={`xl_${idx}`}
                          type="button"
                          onClick={() => {
                            playButtonClickSound();
                            if (lnk.action === 'signup_current') {
                              if (onStartCurrentFunnelSignup) onStartCurrentFunnelSignup();
                              else
                                onNavigateAction(
                                  funnelContext?.role === 'supplier'
                                    ? 'register_supplier'
                                    : 'register_artisan'
                                );
                            } else if (lnk.path) {
                              setIsOpen(false);
                              if (onNavigateFunnelPath) {
                                onNavigateFunnelPath(lnk.path);
                              } else if (typeof window !== 'undefined') {
                                window.location.assign(lnk.path);
                              }
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer ${
                            lnk.action === 'signup_current'
                              ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-xs'
                              : 'bg-[#0C1427] dark:bg-amber-400/20 text-white dark:text-amber-300 border border-[#0C1427] dark:border-amber-400/40 hover:opacity-90'
                          }`}
                        >
                          {lnk.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSendText}
              className="p-2.5 bg-white dark:bg-[#0D162E] border-t border-[#E5DEC9] dark:border-[#1E2E52] flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder={
                  awaitingSuggestionFor
                    ? 'اكتب مقترحك وهبعته مباشرة للسوبر أدمن...'
                    : funnelContext
                    ? `اسأل شموسة عن ${funnelContext.shortLabelAr} أو أي باقة تانية...`
                    : 'اسأل شموسة: تكاليف، تسويق، أسواق، خامات، باقات...'
                }
                className="flex-1 px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#243968] bg-[#FAF7F0] dark:bg-[#0A1124] text-xs text-[#0C1427] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]"
              />
              <button
                type="submit"
                className="p-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white cursor-pointer shrink-0"
                aria-label="إرسال"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

// شريط علوي أنيق يظهر أعلى صفحة الهبوط فقط عند تفعيل فلتر شموسة
export const LandingShamousaFilterBanner: React.FC<{
  filter: LandingSectionFilter | null;
  onClear: () => void;
  onCta: (action: LandingSectionFilter['recommendedCtaAction']) => void;
}> = ({ filter, onClear, onCta }) => {
  if (!filter) return null;
  return (
    <div
      className="sticky top-16 z-40 mx-auto max-w-6xl px-3 sm:px-6 pt-2"
      dir="rtl"
    >
      <div className="rounded-2xl border border-[#EA580C]/45 bg-[#FFFDF8]/95 dark:bg-[#0F1B38]/95 backdrop-blur-md px-4 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
          <span className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
            شموسة خصّصتلك الشاشة: <span className="text-[#C2410C] dark:text-[#FBBF24]">{filter.labelAr}</span>
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCta(filter.recommendedCtaAction)}
            className="px-3 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black cursor-pointer whitespace-nowrap"
          >
            {filter.recommendedCtaLabelAr}
          </button>
          <button
            type="button"
            onClick={onClear}
            className="px-3 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#243968] bg-white dark:bg-[#132040] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>عرض الصفحة كاملة</span>
          </button>
        </div>
      </div>
    </div>
  );
};
