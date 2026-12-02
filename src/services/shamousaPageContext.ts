/**
 * محرك الوعي الحي بالصفحة والرابط الحاليين لشموسة (Page & Route Awareness Engine)
 *
 * يجعل «شموسة» في كل مكان بالمنظومة (صفحة الهبوط، حكاية الشمساوية، الحاسبة المجانية،
 * صفحات الباقات الدعائية، المتاجر، الأسواق، ولوحة تحكم الورشة والمورد والسوبر أدمن)
 * تقرأ الرابط الفعلي (pathname + search + hash)، كود واسم المُحيل، العناوين الظاهرة على الشاشة،
 * وتجيب فوراً وبثقة على أي سؤال عن: «إحنا فين دلوقتي؟ / الصفحة دي اسمها إيه؟ / مكتوب فيها إيه؟ / فين صفحة كذا؟»
 */

import { getPackageFunnelBySlug, STANDALONE_FUNNELS_CATALOG } from '../data/packageFunnels';

export interface LivePageNavLink {
  label: string;
  path: string;
  action?: 'signup_current';
}

export interface LivePageSnapshot {
  pathname: string;
  fullPathWithQuery: string;
  pageNameAr: string;
  pageCategoryAr: string;
  summaryAr: string;
  highlightsAr: string[];
  visibleHeadingsAr: string[];
  referrerName?: string;
  refCode?: string;
  relatedLinks: LivePageNavLink[];
}

export interface PageAwarenessReply {
  text: string;
  extraLinks: LivePageNavLink[];
  snapshot: LivePageSnapshot;
}

export interface PageAwarenessContextInput {
  funnelContext?: {
    key: string;
    titleAr: string;
    shortLabelAr: string;
    role: 'artisan' | 'supplier';
    ctaLabelAr: string;
    subheadlineAr: string;
    highlightsAr: string[];
    storyAr?: string;
  };
  activeView?: string;
  activeViewTitleAr?: string;
  accountRole?: string;
  brandName?: string;
}

const INTERNAL_VIEW_DETAILS: Record<
  string,
  { nameAr: string; summaryAr: string; highlightsAr: string[] }
> = {
  home: {
    nameAr: 'الرئيسية ولوحة قيادة الورشة',
    summaryAr: 'دي الشاشة الرئيسية لورشتك جوه منظومة الشمساوية — منها بتوصل لكل أدواتك بضغطة واحدة.',
    highlightsAr: [
      'بطاقة «هلخصهالك» لوضع الورشة المالي والمخزني بالعامية المصرية',
      'الدخول السريع للحاسبة والمتجر والمخزن والأوردرات والمجتمع',
      'التنبيهات والمهام اليومية ومساعدك الذكي شموسة وصقر',
    ],
  },
  calculator: {
    nameAr: 'حاسبة تكاليف الإنتاج والتسعير الذكية',
    summaryAr: 'هنا بتحسب تكلفة أي قطعة يدوية (خامات + هدر + مصنعية + تغليف + شحن) وتطلع سعر البيع الصح بربح مضمون.',
    highlightsAr: [
      'تدعم أكثر من 65 حرفة في 14 قسماً مختلفاً',
      'حساب الهالك على الصافي والفرق بين الهامش والزيادة بدقة',
      'حفظ المنتج مباشرة في الأرشيف أو نشره في متجرك',
    ],
  },
  archive: {
    nameAr: 'أرشيف المنتجات والمشغولات',
    summaryAr: 'هنا محفوظة كل المنتجات اللي حسبت تكلفتها قبل كده عشان ترجعلها أو تعدل سعرها أو تنشرها في متجرك.',
    highlightsAr: ['مراجعة التكلفة وسعر الجملة والقطاعي لكل قطعة', 'إعادة التصدير للحاسبة أو عمل عرض سعر واتساب'],
  },
  catalog: {
    nameAr: 'كتالوج الورشة والمنتجات',
    summaryAr: 'الكتالوج المنظّم لمنتجات ورشتك وأسعارها وصورها وجاهزيتها للعرض والبيع.',
    highlightsAr: ['ترتيب المنتجات حسب القسم والتصنيف', 'ربط مباشر مع المتجر وسوق الشمساوية'],
  },
  materials: {
    nameAr: 'خاماتي والمخزن',
    summaryAr: 'هنا بتدير رصيد خاماتك في الورشة وتتابع أسعار الشراء وتنبيهات النواقص قبل ما أي خامة تخلص.',
    highlightsAr: ['منظومة الخامات الموحدة الرباعية', 'تنبيه تلقائي عند هبوط الرصيد تحت حد الأمان'],
  },
  purchases: {
    nameAr: 'المشتريات وفواتير الخامات',
    summaryAr: 'تسجيل فواتير شراء الخامات وربطها بالمخزن والخزينة والموردين تلقائياً.',
    highlightsAr: ['تحديث متوسط سعر الخامة تلقائياً', 'متابعة الدفعات الآجلة للموردين'],
  },
  my_store: {
    nameAr: 'لوحة تحكم واستوديو متجري',
    summaryAr: 'هنا بتصمم متجرك الإلكتروني (من 74 سمة عالمية) وتنشر منتجاتك وتتابع التحليلات والكوبونات وكروت QR.',
    highlightsAr: ['74 سمة متجر + 50 لوحة ألوان + 23 خطاً', 'تحليلات الزيارات والنقرات والأكثر إقبالاً', 'أداة صمّملي بوست وكوبونات الخصم'],
  },
  my_orders: {
    nameAr: 'أوردراتي وطلبات العملاء',
    summaryAr: 'هنا بتتابع كل الأوردرات اللي وصلت من متجرك المباشر أو سوق الشمساوية وتجهز أوامر الشغل.',
    highlightsAr: ['استلام فوري بصوت عالٍ وإشعار خلفية', 'متابعة العربون والمتبقي وحالة الشحن'],
  },
  marketplace: {
    nameAr: 'سوق الشمساوية المركزي',
    summaryAr: 'السوق المفتوح اللي بيعرض مشغولات فنانين وورش عيلة الشمساوية للعملاء مباشرة.',
    highlightsAr: ['تصفح حسب الحرفة والمحافظة والسعر', 'سلة موحدة وطلب مباشر من الورش'],
  },
  suppliers_market: {
    nameAr: 'سوق موردين الشمساوية للخامات (B2B)',
    summaryAr: 'سوق الجملة للخامات المعتمدة — الورش بتقارن أسعار الموردين وتطلب خاماتها مباشرة.',
    highlightsAr: ['مقارنة أسعار الموردين لنفس الخامة', 'شرائح كميات متدرجة وطلبات B2B تسمّع في المخزن'],
  },
  family: {
    nameAr: 'مجتمع عيلة الشمساوية (طبلية العيلة)',
    summaryAr: 'بيت العيلة اللي بيجمع الفنانين والموردين والمدربين لتبادل الخبرات والمنشورات والشات الحي.',
    highlightsAr: ['منشورات وتجارب الورش', 'شات العيلة الحي والوصول لصفحة كل عضو'],
  },
  personal_profile: {
    nameAr: 'صفحتي الشخصية ومعرض الأعمال',
    summaryAr: 'بطاقة تعريفك جوه عيلة الشمساوية ومعرض حتى 6 أعمال مميزة + تحليلات زيارات صفحتك.',
    highlightsAr: ['12 سمة شخصية + ألوان وخطوط مخصصة', 'إحصائيات الزيارات والنقرات على صفحتك'],
  },
  executive_brief: {
    nameAr: 'هلخصهالك — الملخص البسيط لورشتك',
    summaryAr: 'ملخص فوري بالعامية المصرية: معاك كام سيولة، ليك كام بره، عليك كام، وقيمة مخزنك.',
    highlightsAr: ['بدون مصطلحات محاسبية معقدة', 'تذكير لطيف للعملاء المتأخرين بالواتساب'],
  },
  supplier_executive_brief: {
    nameAr: 'هلخصهالك للموردين — ملخص المحل والفروع',
    summaryAr: 'ملخص فوري للسيولة في الخزينة وعهد الفروع ومبيعات الكاشير والمخزون والمصانع.',
    highlightsAr: ['متابعة التوريدات المعلقة بين الفروع', 'تقييم المخزون والنواقص لحظياً'],
  },
  treasuries: {
    nameAr: 'الخزينة والأرصدة والعهد',
    summaryAr: 'إدارة خزائن الكاش وإنستاباي وفودافون كاش والبنك وعهد الورشة بدقة.',
    highlightsAr: ['فصل حسابات الورشة عن الجيب الشخصي', 'سجل كامل لكل حركة قبض وصرف'],
  },
  accounts: {
    nameAr: 'دفتر حركة الورشة المالي والحسابات',
    summaryAr: 'كشف حساب شامل لكل إيرادات ومصروفات ومديونيات الورشة.',
    highlightsAr: ['متابعة لينا كام وعلينا كام', 'تصدير وطباعة التقارير'],
  },
  hr: {
    nameAr: 'شؤون العاملين والحرفيين',
    summaryAr: 'إدارة حضور ويوميات وسلف ومكافآت ومرتبات الصنايعية في ورشتك.',
    highlightsAr: ['حساب المستحقات بضغطة واحدة', 'ربط الصرف بالخزينة'],
  },
  supplier_pos: {
    nameAr: 'كاشير نقاط البيع للموردين (POS)',
    summaryAr: 'شاشة البيع السريع بالباركود والوزن والكسور وطباعة الإيصال الحراري 80 ملم.',
    highlightsAr: ['فتح وتقفيل الوردية بدقة', 'بيع نقدي وإنستاباي ومحافظ وآجل'],
  },
  supplier_erp_hub: {
    nameAr: 'مركز قيادة الفروع والخزينة (ERP للموردين)',
    summaryAr: 'إدارة شجرة الفروع والمخزن الرئيسي واستلام توريدات الفروع للخزينة.',
    highlightsAr: ['متابعة كل فرع لحظة بلحظة', 'تأكيد استلام توريدات الفروع'],
  },
  my_subscriptions: {
    nameAr: 'اشتراكاتي وباقات المنظومة',
    summaryAr: 'هنا بتشوف باقاتك المفعّلة وتضيف أي باقة جديدة أو تشارك روابط الدعوة والباقات.',
    highlightsAr: ['الباقة الأساسية مجانية للأبد', 'تفعيل وفصل الباقات المرنة حسب احتياجك'],
  },
  admin: {
    nameAr: 'لوحة تحكم السوبر أدمن والإدارة الشاملة',
    summaryAr: 'مركز إدارة منظومة الشمساوية بالكامل (الورش، الموردين، الأسواق، التحليلات، السمات، والروابط).',
    highlightsAr: ['إدارة الورش والموردين والطلبات', 'تحليلات المنظومة والباقات والتحكم في الواجهات'],
  },
};

function normAr(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/[؟?!.,،؛:()[\]"'«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readVisiblePageHeadings(): string[] {
  if (typeof document === 'undefined') return [];
  try {
    const els = Array.from(document.querySelectorAll('main h1, main h2, section h1, section h2, h1, h2'));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const el of els) {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 4 || text.length > 110) continue;
      if (seen.has(text)) continue;
      seen.add(text);
      out.push(text);
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function resolveLivePageSnapshot(ctx?: PageAwarenessContextInput): LivePageSnapshot {
  let rawPathname = '/';
  let rawSearch = '';
  let decodedPath = '/';
  let referrerName: string | undefined;
  let refCode: string | undefined;

  if (typeof window !== 'undefined') {
    rawPathname = window.location.pathname || '/';
    rawSearch = window.location.search || '';
    try {
      decodedPath = decodeURIComponent(rawPathname);
    } catch {
      decodedPath = rawPathname;
    }
    try {
      const sp = new URLSearchParams(rawSearch);
      const by = (sp.get('by') || sp.get('from') || sp.get('inviter') || '').trim();
      const ref = (sp.get('ref') || sp.get('r') || sp.get('referral') || '').trim();
      if (by) referrerName = by.slice(0, 60);
      if (ref) refCode = ref.slice(0, 40);
    } catch {}
  }

  const cleanPath = decodedPath.replace(/\/+$/, '') || '/';
  const lowerPath = cleanPath.toLowerCase();
  const fullPathWithQuery = `${cleanPath}${rawSearch || ''}`;
  const visibleHeadingsAr = readVisiblePageHeadings();

  // 1) About Us / Our Story (/about, /our-story, /story, /من-نحن)
  if (
    /^\/(?:about|about-us|our-story|story|من-نحن)(?:\/|$)/i.test(cleanPath) ||
    ctx?.funnelContext?.key === 'standalone:about'
  ) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'صفحة «حكاية الشمساوية» (من نحن — قصتنا وعيلتنا)',
      pageCategoryAr: 'صفحة التعريف وقصة النشأة',
      summaryAr:
        'إحنا دلوقتي واقفين في صفحة **«حكاية الشمساوية» (من نحن)** — الصفحة اللي بتحكي القصة الحقيقية لنشأة منظومة الشمساوية من قلب **الشمس كرافت** وتطورها التقني مع **تايجوس (Tygos)** بقيادة **المهندس حسام بسيوني**، وفلسفتنا الأساسية: **«إحنا مش بنبني منصة... إحنا بنبني عيلة — عيلة كلنا في ضهر بعض»**.',
      highlightsAr: [
        'النشأة الحقيقية: بدأت من تجربة ورشة فعلية في «الشمس كرافت» لحل مشاكل الخامات والتسعير والإدارة.',
        'التحول التقني مع «تايجوس Tygos» بقيادة م. حسام بسيوني لتبسيط التكنولوجيا لكل حرفي ومورد ومدرب.',
        'فكرة العيلة الواحدة: فنانين وورش وموردين ومدربين وعملاء بيسندوا بعض داخل مجتمع حقيقي.',
        'صقر وشموسة، والرؤية المستقبلية لوصول شغلنا اليدوي للعالمية.',
      ],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'خليك جزء من العيلة (تسجيل مجاني) ☀️', path: '/signup', action: 'signup_current' },
        { label: 'جرّب حاسبة التسعير المجانية 🧮', path: '/free-calculator' },
        { label: 'ادخل سوق الشمساوية 🛍️', path: '/market' },
        { label: 'العودة للصفحة الرئيسية 🏠', path: '/' },
      ],
    };
  }

  // 2) Free Calculator (/free-calculator)
  if (
    /^\/(?:free-calculator|calculator-free|pricing-calculator)(?:\/|$)/i.test(lowerPath) ||
    ctx?.funnelContext?.key === 'standalone:free_calculator'
  ) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'حاسبة تسعير الهاند ميد المجانية (بدون تسجيل)',
      pageCategoryAr: 'أداة تسعير مجانية للزوار',
      summaryAr:
        'إحنا دلوقتي في **حاسبة تسعير الهاند ميد المجانية** — بتحسبلك تكلفة قطعتك اليدوية (خامات + هدر + مصنعية + تغليف + شحن) وتطلّعلك السعر العادل وهامش الربح الصح في ثواني ومن غير تسجيل!',
      highlightsAr: [
        'حساب تكلفة الخامات ونسبة الهالك بدقة',
        'حساب وقت الشغل والمصنعية والتغليف والعمولات',
        'إخراج سعر الجملة والقطاعي وصافي الربح الحقيقي',
      ],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سجّل مجاناً واحفظ منتجاتك للأبد 🚀', path: '/signup', action: 'signup_current' },
        { label: 'اقرأ حكاية الشمساوية 💛', path: '/about' },
        { label: 'شوف باقة المتجر (74 سمة) 🏪', path: '/go/artisan/store' },
      ],
    };
  }

  // 3) Dedicated App Install Page (/install-app, /download, /app, /apk)
  if (/^\/(?:install-app|install|download|app|apk)(?:\/|$)/i.test(lowerPath)) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'صفحة تثبيت تطبيق الشمساوية على الموبايل',
      pageCategoryAr: 'تثبيت التطبيق المباشر',
      summaryAr:
        'إحنا دلوقتي في **صفحة تثبيت تطبيق الشمساوية** — منها تقدر تثبّت المنظومة كتطبيق مستقل بأيقونة على موبايلك (أندرويد أو آيفون) وتستقبل إشعارات الأوردرات في الخلفية وكل التحديثات توصلك تلقائياً.',
      highlightsAr: [
        'تثبيت مباشر بضغطة واحدة على أندرويد (Chrome WebAPK)',
        'تحديثات فورية أوتوماتيك بدون إعادة تحميل التطبيق',
        'إشعارات أوردرات فورية في الخلفية بصوت قوي واهتزاز',
      ],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'الصفحة الرئيسية 🏠', path: '/' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
      ],
    };
  }

  // 4) Dedicated Package Funnels (/go/artisan/*, /go/supplier/*, /go/falcon, /go/shamousa)
  const goMatch = lowerPath.match(/^\/go\/(artisan|supplier)\/([^/]+)/i);
  if (goMatch) {
    const role = goMatch[1].toLowerCase() as 'artisan' | 'supplier';
    const slug = goMatch[2].toLowerCase();
    const funnel = getPackageFunnelBySlug(role, slug);
    if (funnel) {
      return {
        pathname: cleanPath,
        fullPathWithQuery,
        pageNameAr: `صفحة ${funnel.titleAr}`,
        pageCategoryAr: role === 'supplier' ? 'صفحة باقة موردين مخصصة' : 'صفحة باقة فنانين وورش مخصصة',
        summaryAr: `إحنا دلوقتي في **${funnel.titleAr}** — ${funnel.subheadlineAr}`,
        highlightsAr: funnel.highlightsAr.slice(0, 5),
        visibleHeadingsAr,
        referrerName,
        refCode,
        relatedLinks: [
          { label: `${funnel.ctaLabelAr} 🚀`, path: '/signup', action: 'signup_current' },
          { label: 'حاسبة التسعير المجانية 🧮', path: '/free-calculator' },
          { label: 'حكاية الشمساوية (من نحن) 💛', path: '/about' },
          { label: 'الصفحة الرئيسية للمنظومة 🏠', path: '/' },
        ],
      };
    }
  }

  if (lowerPath === '/go/falcon' || lowerPath === '/go/shamousa') {
    const key = lowerPath === '/go/falcon' ? 'falcon' : 'shamousa';
    const sf = STANDALONE_FUNNELS_CATALOG[key];
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: `صفحة ${sf.titleAr}`,
      pageCategoryAr: 'صفحة ميزة ذكية مخصصة',
      summaryAr: `إحنا دلوقتي في **${sf.titleAr}** — ${sf.subheadlineAr}`,
      highlightsAr: sf.highlightsAr.slice(0, 5),
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: `${sf.ctaLabelAr} 🚀`, path: '/signup', action: 'signup_current' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'الصفحة الرئيسية 🏠', path: '/' },
      ],
    };
  }

  // 5) Central Marketplace (/market) & Suppliers Market (/suppliers-market)
  if (lowerPath === '/market' || lowerPath === '/m') {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'سوق الشمساوية المركزي للمنتجات اليدوية',
      pageCategoryAr: 'السوق العام للعملاء',
      summaryAr:
        'إحنا دلوقتي في **سوق الشمساوية المركزي** — هنا بتتصفح وتشتري منتجات هاند ميد أصلية مباشرة من ورش وفنانين عيلة الشمساوية.',
      highlightsAr: [
        'منتجات يدوية حقيقية من فنانين معتمدين',
        'بحث ذكي حسب الحرفة والسعر والمحافظة',
        'سلة شراء موحدة وتتبع مباشر للأوردر',
      ],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سوق الموردين للخامات 🚚', path: '/suppliers-market' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'افتح متجرك مجاناً 🏪', path: '/go/artisan/store' },
      ],
    };
  }

  if (lowerPath === '/suppliers-market') {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'سوق موردين الشمساوية للخامات (B2B)',
      pageCategoryAr: 'سوق خامات الورش',
      summaryAr:
        'إحنا دلوقتي في **سوق موردين الشمساوية للخامات** — هنا أصحاب الورش بيشتروا خاماتهم بالجملة ويقارنوا الأسعار بين الموردين المعتمدين.',
      highlightsAr: [
        'مقارنة أسعار الخامات بين الموردين',
        'أسعار جملة وشرائح كميات متدرجة للورش',
        'طلب مباشر يوصل لورشتك',
      ],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سجّل كمورد خامات 🚚', path: '/go/supplier/store' },
        { label: 'سوق الشمساوية للمنتجات 🛍️', path: '/market' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
      ],
    };
  }

  // 6) Public Artisan or Supplier Storefront / Product
  if (/^\/(?:store|s|w|artist)\/[^/]+/i.test(lowerPath)) {
    const storeTitle = visibleHeadingsAr[0] || (typeof document !== 'undefined' ? document.title.split('|')[0].trim() : 'متجر فنان');
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: `متجر «${storeTitle}» على منظومة الشمساوية`,
      pageCategoryAr: 'متجر إلكتروني لورشة / فنان',
      summaryAr: `إحنا دلوقتي جوه المتجر الإلكتروني الخاص بـ **«${storeTitle}»** على منظومة الشمساوية — تقدر تتصفح المنتجات وتضيف للسلة وتطلب مباشرة.`,
      highlightsAr: ['تصفح منتجات الورشة بالأسعار والصور', 'إضافة للسلة وتأكيد الأوردر في ثواني'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سوق الشمساوية المركزي 🛍️', path: '/market' },
        { label: 'اعمل متجر زي ده مجاناً 🏪', path: '/go/artisan/store' },
      ],
    };
  }

  if (/^\/supplier\/[^/]+/i.test(lowerPath)) {
    const supTitle = visibleHeadingsAr[0] || 'متجر مورد خامات';
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: `متجر المورد «${supTitle}» للخامات`,
      pageCategoryAr: 'متجر مورد خامات B2B',
      summaryAr: `إحنا دلوقتي جوه متجر المورد **«${supTitle}»** لخامات ومستلزمات الحرف اليدوية على منظومة الشمساوية.`,
      highlightsAr: ['استعراض الخامات وشرائح أسعار الجملة', 'إرسال طلب توريد مباشر'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سوق الموردين بالكامل 🚚', path: '/suppliers-market' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
      ],
    };
  }

  if (/^\/(?:product|p)\/[^/]+/i.test(lowerPath)) {
    const prodTitle = visibleHeadingsAr[0] || 'صفحة منتج يدوي';
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: `صفحة المنتج: ${prodTitle}`,
      pageCategoryAr: 'صفحة عرض وطلب منتج مباشر',
      summaryAr: `إحنا دلوقتي على صفحة المنتج **«${prodTitle}»** — تقدر تشوف تفاصيله وسعره وتطلبه مباشرة من الفنان.`,
      highlightsAr: ['تفاصيل وصور وسعر القطعة', 'طلب فوري وتوصيل من الورشة'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'سوق الشمساوية المركزي 🛍️', path: '/market' },
      ],
    };
  }

  // 7) Auth / Client Portal
  if (/^\/(?:login|signup|register)/i.test(lowerPath)) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: lowerPath.includes('signup') || lowerPath.includes('register')
        ? 'صفحة إنشاء حساب جديد في عيلة الشمساوية'
        : 'بوابة تسجيل الدخول لمنظومة الشمساوية',
      pageCategoryAr: 'بوابة الحسابات',
      summaryAr: 'إحنا دلوقتي في بوابة الدخول والتسجيل — تقدر تدخل لحسابك أو تنشئ ورشة/متجر جديد مجاناً في دقيقة.',
      highlightsAr: ['تسجيل فنان / ورشة أو مورد خامات', 'الدخول بالبريد أو حساب جوجل'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'الصفحة الرئيسية 🏠', path: '/' },
      ],
    };
  }

  if (/^\/(?:client|c)(?:\/|$)/i.test(lowerPath)) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: 'بوابة العميل وتتبع الطلبات',
      pageCategoryAr: 'بوابة العملاء',
      summaryAr: 'إحنا دلوقتي في **بوابة تتبع طلبات العملاء** — اكتب رقم موبايلك أو كود الأوردر لمتابعة حالة طلبيتك لحظة بلحظة.',
      highlightsAr: ['متابعة حالة التنفيذ والشحن', 'العودة لسوق الشمساوية في أي وقت'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [{ label: 'سوق الشمساوية 🛍️', path: '/market' }],
    };
  }

  // 8) Explicit FunnelContext fallback
  if (ctx?.funnelContext) {
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: `صفحة ${ctx.funnelContext.titleAr}`,
      pageCategoryAr: 'صفحة مخصصة في منظومة الشمساوية',
      summaryAr: `إحنا دلوقتي في **${ctx.funnelContext.titleAr}** — ${ctx.funnelContext.subheadlineAr}`,
      highlightsAr: ctx.funnelContext.highlightsAr.slice(0, 5),
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: `${ctx.funnelContext.ctaLabelAr} 🚀`, path: '/signup', action: 'signup_current' },
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'الصفحة الرئيسية 🏠', path: '/' },
      ],
    };
  }

  // 9) Logged-in internal dashboard view
  if (ctx?.activeView) {
    const info = INTERNAL_VIEW_DETAILS[ctx.activeView];
    const viewName = info?.nameAr || ctx.activeViewTitleAr || ctx.activeView;
    const brandNote = ctx.brandName ? ` (حساب: **${ctx.brandName}**)` : '';
    return {
      pathname: cleanPath,
      fullPathWithQuery,
      pageNameAr: viewName,
      pageCategoryAr: 'شاشة داخلية في لوحة التحكم',
      summaryAr: info
        ? `إحنا دلوقتي جوه شاشة **«${viewName}»**${brandNote} — ${info.summaryAr}`
        : `إحنا دلوقتي جوه شاشة **«${viewName}»**${brandNote} داخل منظومة الشمساوية.`,
      highlightsAr: info?.highlightsAr || ['تقدر تستخدم القائمة الجانبية أو تطلب مني أساعدك في أي خطوة جوه الشاشة دي.'],
      visibleHeadingsAr,
      referrerName,
      refCode,
      relatedLinks: [
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'تثبيت التطبيق على الموبايل 📲', path: '/install-app' },
      ],
    };
  }

  // 10) Default Root Landing Page (/)
  return {
    pathname: cleanPath,
    fullPathWithQuery,
    pageNameAr: 'الصفحة الرئيسية لمنظومة الشمساوية',
    pageCategoryAr: 'الصفحة التعريفية الرئيسية',
    summaryAr:
      'إحنا دلوقتي في **الصفحة الرئيسية لمنظومة الشمساوية** — البوابة اللي بتعرّفك على الـ 7 أنظمة المتكاملة للورش والفنانين والموردين، وباقات الاشتراك المرنة، وسوق الشمساوية، وسوق الموردين، وحكاية الشمساوية.',
    highlightsAr: [
      'نظرة شاملة على أنظمة التسعير والمخازن والمتاجر الـ 74 سمة والخزائن',
      'قسم الباقات المرنة (الأساسية مجانية للأبد + باقات الإطلاق المفتوحة)',
      'عينات حية من سوق الشمساوية وسوق الموردين',
      'دخول مباشر لحكاية الشمساوية وحاسبة التسعير المجانية',
    ],
    visibleHeadingsAr,
    referrerName,
    refCode,
    relatedLinks: [
      { label: 'اقرأ حكاية الشمساوية (من نحن) 💛', path: '/about' },
      { label: 'جرّب الحاسبة المجانية 🧮', path: '/free-calculator' },
      { label: 'ثبّت التطبيق على موبايلك 📲', path: '/install-app' },
      { label: 'سوق الشمساوية 🛍️', path: '/market' },
    ],
  };
}

/**
 * فحص ذكي جداً: هل يسأل الزائر/المستخدم «إحنا فين دلوقتي؟ / الصفحة دي اسمها إيه؟ / فيها إيه؟ / فين صفحة كذا؟»
 * يجيب فوراً بالعامية المصرية الدافئة مع قراءة الرابط الحالي والعناوين الظاهرة وروابط الانتقال!
 */
export function tryAnswerPageAwarenessQuestion(
  rawQuery: string,
  ctx?: PageAwarenessContextInput
): PageAwarenessReply | null {
  const norm = normAr(rawQuery);
  if (!norm || norm.length > 260) return null;

  const snapshot = resolveLivePageSnapshot(ctx);

  // A) "Where am I / What page is this / What's written here / What is this link?"
  const asksWhereAmI =
    /(احنا فين|انا فين|انتي فين|واقفين فين|واقف فين|موجودين فين|موجود فين|انهي صفحه|اي صفحه|ايه الصفحه|الصفحه دي اسمها|اسم الصفحه|صفحه ايه دي|احنا في صفحه|احنا علي صفحه|احنا على صفحه|الصفحه اللي احنا فيها|الصفحه الحاليه|الرابط ده بتاع|اللينك ده بتاع|الرابط ده ايه|اللينك ده ايه|انا داخل منين|مين بعتلي الرابط|مين دعاني|الصفحه دي فيها ايه|الصفحه دي بتتكلم عن|مكتوب ايه في الصفحه|ايه اللي في الصفحه|where am i|what page|current page)/.test(
      norm
    );

  if (asksWhereAmI) {
    const refLine = snapshot.referrerName
      ? `\n• 💌 **وصلت هنا بدعوة من:** **${snapshot.referrerName}**${snapshot.refCode ? ` (كود: \`${snapshot.refCode}\`)` : ''}`
      : snapshot.refCode
      ? `\n• 💌 **كود الإحالة على الرابط:** \`${snapshot.refCode}\``
      : '';

    const highlightsBullets = snapshot.highlightsAr.slice(0, 4).map((h) => `• ${h}`).join('\n');
    const headingsLine =
      snapshot.visibleHeadingsAr.length > 0
        ? `\n\n📌 **أبرز العناوين الظاهرة قدامك دلوقتي:**\n${snapshot.visibleHeadingsAr
            .slice(0, 4)
            .map((h) => `— ${h}`)
            .join('\n')}`
        : '';

    const text =
      `أنا معاكي/معاك خطوة بخطوة وشايفة بالظبط إحنا واقفين فين! ☀️\n\n` +
      `📍 **الصفحة الحالية:** **${snapshot.pageNameAr}**\n` +
      `🔗 **المسار الحالي:** \`${snapshot.fullPathWithQuery}\`${refLine}\n\n` +
      `${snapshot.summaryAr}\n\n` +
      `**أهم اللي موجود في الصفحة دي:**\n${highlightsBullets}${headingsLine}\n\n` +
      `لو عايز تسأل عن أي نقطة جوه الصفحة دي أو أوديك لأي صفحة تانية في المنظومة قولّي بس وأنا تحت أمرك! 💛`;

    return {
      text,
      extraLinks: snapshot.relatedLinks,
      snapshot,
    };
  }

  // B) Explicit directory / "Where is page X / Send me the link to X"
  const asksForSpecificPage = /(فين صفحه|عايز صفحه|وديني|روح لصفحه|رابط صفحه|لينك صفحه|رابط تحميل|لينك تحميل|تحميل التطبيق|تثبيت التطبيق|تسطيب التطبيق|ملف apk|ابك|روابط المنظومه|كل الصفحات|الصفحات الموجوده)/.test(
    norm
  );

  if (asksForSpecificPage) {
    if (/(تحميل|تثبيت|تسطيب|تطبيق|apk|ابك|موبايل)/.test(norm)) {
      return {
        text:
          `تحت أمرك 📲☀️ تقدر تثبّت **تطبيق الشمساوية** على موبايلك مباشرة (أندرويد أو آيفون) من صفحة التثبيت المخصصة، وكل التحديثات الجديدة بتوصلك أوتوماتيك بدون ما تعيد التحميل:\n` +
          `• 🔗 **صفحة التثبيت المباشرة:** \`/install-app\`\n\n` +
          `اضغط على الزر تحت عشان تفتح صفحة التثبيت فوراً أو تبعتها لأي حد من صحابك!`,
        extraLinks: [
          { label: 'افتح صفحة تثبيت التطبيق الآن 📲', path: '/install-app' },
          { label: 'حكاية الشمساوية 💛', path: '/about' },
        ],
        snapshot,
      };
    }

    if (/(من نحن|حكايه|قصه|قصتنا|عيلتنا|about)/.test(norm)) {
      return {
        text:
          `صفحة **«حكاية الشمساوية» (من نحن)** موجودة هنا مباشرة ☀️💛 (\`/about\`) — بتحكي نشأة الفكرة من **الشمس كرافت** و**تايجوس** بقيادة **م. حسام بسيوني**، وإننا بنبني عيلة كلنا في ضهر بعض.`,
        extraLinks: [
          { label: 'افتح صفحة «حكاية الشمساوية» 💛', path: '/about' },
          { label: 'جرّب الحاسبة المجانية 🧮', path: '/free-calculator' },
        ],
        snapshot,
      };
    }

    if (/(حاسبه|تسعير|تكلفه)/.test(norm)) {
      return {
        text: `**حاسبة التسعير المجانية بدون تسجيل** جاهزة هنا مباشرة 🧮☀️ (\`/free-calculator\`) — احسب تكلفة وربح قطعتك في ثواني!`,
        extraLinks: [{ label: 'افتح حاسبة التسعير المجانية 🧮', path: '/free-calculator' }],
        snapshot,
      };
    }

    if (/(سوق الموردين|موردين|خامات)/.test(norm)) {
      return {
        text: `**سوق موردين الشمساوية للخامات (B2B)** موجود هنا مباشرة 🚚☀️ (\`/suppliers-market\`).`,
        extraLinks: [
          { label: 'افتح سوق الموردين 🚚', path: '/suppliers-market' },
          { label: 'باقة متجر الموردين B2B 📦', path: '/go/supplier/store' },
        ],
        snapshot,
      };
    }

    if (/(سوق الشمساويه|السوق|منتجات)/.test(norm)) {
      return {
        text: `**سوق الشمساوية المركزي للمنتجات اليدوية** موجود هنا مباشرة 🛍️☀️ (\`/market\`).`,
        extraLinks: [{ label: 'افتح سوق الشمساوية 🛍️', path: '/market' }],
        snapshot,
      };
    }

    // General directory of key platform pages
    return {
      text:
        `إنت حالياً في **${snapshot.pageNameAr}** (\`${snapshot.pathname}\`)، ودي أهم صفحات وروابط منظومة الشمساوية تقدر تدخل أي واحدة فيهم بضغطة واحدة ☀️:\n` +
        `• 🏠 **الرئيسية:** \`/\`\n` +
        `• 💛 **حكاية الشمساوية (من نحن):** \`/about\`\n` +
        `• 🧮 **حاسبة التسعير المجانية:** \`/free-calculator\`\n` +
        `• 🛍️ **سوق الشمساوية للمنتجات:** \`/market\`\n` +
        `• 🚚 **سوق الموردين للخامات:** \`/suppliers-market\`\n` +
        `• 🏪 **باقة المتجر العالمي (74 سمة):** \`/go/artisan/store\`\n` +
        `• 🦅 **استوديو صقر للبوستات:** \`/go/falcon\`\n` +
        `• 📲 **تثبيت التطبيق على الموبايل:** \`/install-app\``,
      extraLinks: [
        { label: 'حكاية الشمساوية 💛', path: '/about' },
        { label: 'الحاسبة المجانية 🧮', path: '/free-calculator' },
        { label: 'تثبيت التطبيق 📲', path: '/install-app' },
        { label: 'سوق الشمساوية 🛍️', path: '/market' },
      ],
      snapshot,
    };
  }

  return null;
}

/**
 * توليد سياق نصي مختصر ودقيق للرابط والصفحة الحالية يُحقن في طلبات الذكاء الاصطناعي لشموسة وصقر
 */
export function buildPageAwarenessPromptBlock(ctx?: PageAwarenessContextInput): string {
  const snap = resolveLivePageSnapshot(ctx);
  const headings = snap.visibleHeadingsAr.length
    ? `العناوين الظاهرة على الشاشة الآن: ${snap.visibleHeadingsAr.join(' | ')}`
    : '';
  const ref = snap.referrerName
    ? `الداعي (رابط الإحالة): ${snap.referrerName}${snap.refCode ? ` (${snap.refCode})` : ''}`
    : snap.refCode
    ? `كود الإحالة: ${snap.refCode}`
    : '';
  return [
    `[وعي شموسة بالصفحة الحالية للمستخدم]`,
    `- اسم الصفحة الحالية: ${snap.pageNameAr} (${snap.pageCategoryAr})`,
    `- المسار والرابط الحالي: ${snap.fullPathWithQuery}`,
    `- ملخص محتوى الصفحة: ${snap.summaryAr}`,
    ref ? `- ${ref}` : '',
    headings ? `- ${headings}` : '',
    `- قاعدة إلزامية: إذا سأل المستخدم "إحنا فين / أنهي صفحة / اسم الصفحة إيه / فيها إيه / اللينك ده بتاع إيه"، أجيبه فوراً بدقة تامة بناءً على البيانات أعلاه ولا تقولي أبداً إن السؤال خارج المنظومة!`,
  ]
    .filter(Boolean)
    .join('\n');
}
