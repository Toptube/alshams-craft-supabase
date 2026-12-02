import {
  AiAssistantChoice,
  getStoredSubscriptionPackagesConfig,
  getSubscriptionPackages,
  PackageLandingOverride,
  SubscriptionPackageId,
} from '../types/subscriptions';
import { getPublicAppOrigin } from '../lib/runtimeConfig';

export type FunnelAudienceRole = 'artisan' | 'supplier';

export type StandaloneFunnelKey =
  | 'free_calculator'
  | 'falcon'
  | 'shamousa'
  | 'about'
  | 'main'
  | 'market'
  | 'suppliers_market';

export interface PackageFunnelDefinition {
  /** مفتاح فريد للدمج مع إعدادات السوبر أدمن وصور المشاركة */
  key: string;
  kind: 'package' | 'standalone';
  role: FunnelAudienceRole;
  packageId?: SubscriptionPackageId;
  aiChoices?: AiAssistantChoice[];
  slug: string;
  path: string;
  shortLabelAr: string;
  titleAr: string;
  headlineAr: string;
  subheadlineAr: string;
  storyAr: string;
  problemPointsAr: string[];
  highlightsAr: string[];
  ctaLabelAr: string;
  secondaryNoteAr: string;
  ogTitleAr: string;
  ogDescriptionAr: string;
  defaultImageUrl: string;
  accentHex: string;
  interactiveDemoType: 'storefront' | 'calculator' | 'falcon' | 'shamousa' | 'inventory' | 'finance' | 'team' | 'profile';
}

export const ARTISAN_PACKAGE_SLUGS: Record<SubscriptionPackageId, string> = {
  core_free: 'start',
  storefront_catalog: 'store',
  production_pricing: 'pricing',
  inventory_purchases: 'inventory',
  finance_crm: 'finance',
  hr_pos_branches: 'team',
  ai_assistants: 'ai',
};

export const SUPPLIER_PACKAGE_SLUGS: Record<SubscriptionPackageId, string> = {
  core_free: 'start',
  storefront_catalog: 'store',
  production_pricing: 'pricing',
  inventory_purchases: 'warehouse',
  finance_crm: 'finance',
  hr_pos_branches: 'pos',
  ai_assistants: 'ai',
};

export const PACKAGE_FUNNELS_CATALOG: PackageFunnelDefinition[] = [
  // ── 7 باقات الفنانين والورش ──
  {
    key: 'artisan:core_free',
    kind: 'package',
    role: 'artisan',
    packageId: 'core_free',
    slug: 'start',
    path: '/go/artisan/start',
    shortLabelAr: 'الباقة الأساسية التأسيسية',
    titleAr: 'صفحتك الشخصية كفنان + عيلة الشمساوية (مجانية للأبد)',
    headlineAr: 'اعمل لنفسك بورتفوليو احترافي وسط أكبر عيلة فنانين في مصر — مجاناً للأبد',
    subheadlineAr: 'ابدأ بخطوة خفيفة بدون زحمة: صفحتك الشخصية، معرض أعمالك، مستواك الحرفي، ومجتمع عيلة الشمساوية.',
    storyAr:
      'مش لازم تبدأ بحسابات معقدة من أول يوم. الباقة الأساسية التأسيسية بتديك مكان محترم تعرض فيه شغلك ونبذتك وخبراتك ومشاركاتك التدريبية، وتدخل «طبلية عيلة الشمساوية» تتبادل الخبرات مع فنانين وموردين حقيقيين — ومجانية مدى الحياة.',
    problemPointsAr: [
      'شغلك متفرق على صفحات السوشيال ومفيش رابط واحد يجمع معرض أعمالك ونبذتك',
      'بتحتاج تسأل أهل خبرة في حرفتك ومش لاقي مجتمع حقيقي بيفهم شغلك',
      'خايف تدخل برنامج إدارة كبير يتوهك بأزرار كتير مش محتاجها دلوقتي',
    ],
    highlightsAr: [
      'صفحتك الشخصية الكاملة: مستواك، نبذتك، روابط تواصلك ومعرض أعمالك',
      'دخول مباشر لمجتمع «عيلة الشمساوية» لتبادل الخبرات والفرص',
      'واجهة هادئة بدون أي زحمة وتقدر تضيف أي باقة تانية في ثانية وقت ما تكبر',
      'مسار ترحيب ذكي في 3 دقائق يكافئك بنقاط فورية في محفظة الباقات',
    ],
    ctaLabelAr: 'افتح صفحتي المجانية الآن',
    secondaryNoteAr: 'مجانية للأبد · بدون بطاقة بنكية · تبدأ فوراً بدون شاشات بيع مزعجة',
    ogTitleAr: 'الباقة الأساسية للفنانين وصفحتك الشخصية | منظومة الشمساوية',
    ogDescriptionAr: 'بورتفوليو احترافي مجاني للأبد + مجتمع عيلة الشمساوية للفنانين وأصحاب الورش في مصر.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#059669',
    interactiveDemoType: 'profile',
  },
  {
    key: 'artisan:storefront_catalog',
    kind: 'package',
    role: 'artisan',
    packageId: 'storefront_catalog',
    slug: 'store',
    path: '/go/artisan/store',
    shortLabelAr: 'باقة المتجر العالمي والكتالوج',
    titleAr: 'متجرك الإلكتروني العالمي بـ 74 سمة تفاعلية + كتالوجك الذكي',
    headlineAr: 'افتح متجرك الإلكتروني باسم ورشتك في دقيقتين وبيع برابط مباشر احترافي',
    subheadlineAr: 'اختار من 74 سمة عالمية مخصصة للحرف اليدوية، ارفع منتجاتك بصورها، وشارك رابط كل قطعة على واتساب وفيسبوك بصورتها وسعرها.',
    storyAr:
      'بدل ما تبعت 20 صورة في الشات للعميل وتكتب الأسعار كل مرة من جديد، متجرك على الشمساوية بيجمع كل قطعك بشكل يليق بفنك. كل منتج ليه رابط مستقل بيظهر بصورته وسعره على واتساب، والعميل يطلب بضغطة واحدة وتتابع أوردراتك من مكان واحد.',
    problemPointsAr: [
      'العملاء بيسألوا عن الأسعار والمقاسات كل شوية في الرسايل وبيضيع وقتك في الرد المتكرر',
      'عمل موقع خاص بيك بيكلف آلاف الجنيهات واستضافة وصيانة شهرية',
      'روابط منتجاتك العادية مش بتطلع بصورة القطعة لما تبعتها على واتساب أو فيسبوك',
    ],
    highlightsAr: [
      'متجر إلكتروني مستقل باسم ورشتك ورابط فرعي مباشر + كود QR جاهز للطباعة',
      '74 سمة احترافية (فخار، مكرمية، جلود، إكسسوارات، أخشاب...) مع استوديو تعديل فوري',
      'رابط ذكي لكل منتج يظهر بصورة القطعة وسعرها فوراً عند المشاركة على واتساب وفيسبوك',
      'ظهور تلقائي في «سوق الشمساوية» + نظام كوبونات خصم وبانرات عروض + إدارة أوردراتك',
    ],
    ctaLabelAr: 'أنشئ متجرك الإلكتروني الآن',
    secondaryNoteAr: 'مجاناً لفترة الإطلاق · يتفعل متجرك فوراً فور التسجيل بدون أي تعقيد',
    ogTitleAr: 'متجرك الإلكتروني العالمي بـ 74 سمة | منظومة الشمساوية',
    ogDescriptionAr: 'افتح متجر ورشتك الإلكتروني في دقيقتين مع كتالوج ذكي، روابط منتجات بصورتها، و74 سمة عالمية.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#EA580C',
    interactiveDemoType: 'storefront',
  },
  {
    key: 'artisan:production_pricing',
    kind: 'package',
    role: 'artisan',
    packageId: 'production_pricing',
    slug: 'pricing',
    path: '/go/artisan/pricing',
    shortLabelAr: 'باقة التصنيع والتسعير الذكي',
    titleAr: 'حاسبة التسعير الذكي وأوامر الشغل وأرشيف الوصفات',
    headlineAr: 'اعرف تكلفة قطعتك بالملّي وسعّر صح عشان شغلك يكسب بجد',
    subheadlineAr: 'احسب الخامات + نسبة الهدر + ساعات شغلك + المصاريف غير المباشرة + صافي ربحك، واحفظ كل وصفة في أرشيف ورشتك.',
    storyAr:
      'أكبر سبب بيخلي فنانين شاطرين يشتغلوا كتير وميلاقوش فلوس في آخر الشهر هو التسعير بالتقدير. باقة التصنيع والتسعير بتحسبلك كل جرام خامة وكل دقيقة تعب وهدر، وتطلعلك سعر الجملة وسعر القطاعي العادل وتحفظ وصفاتك وتتابع أوامر الشغل خطوة بخطوة.',
    problemPointsAr: [
      'بتسعّر بالويم أو زي السوق وبتكتشف في الآخر إنك بتخسر في الخامات والهدر',
      'لما سعر خامة يزيد مش بتلحق تعيد حساب كل المنتجات اللي بتستخدمها',
      'أوامر الشغل المطلوبة بتتلخبط ومواعيد التسليم بتضغطك',
    ],
    highlightsAr: [
      'حاسبة تسعير احترافية (خامات + هدر + أجر يد + مصاريف ورشة + هامش ربح)',
      'أرشيف كامل للوصفات والمنتجات (BOM) عشان ترجعلها وتحدث أسعارها بضغطة',
      'إدارة أوامر الشغل والتصنيع ومتابعة التسليم للمخزن أو للعميل',
      'أدلة تشغيل تفاعلية «نبدأ ورشتنا» و«يومك في الورشة» لترتيب شغلك',
    ],
    ctaLabelAr: 'ابدأ التسعير الذكي لورشتك',
    secondaryNoteAr: 'تقدر كمان تجرب الحاسبة المجانية مباشرة الآن قبل التسجيل',
    ogTitleAr: 'باقة التصنيع والتسعير الذكي للورش | منظومة الشمساوية',
    ogDescriptionAr: 'احسب تكلفة الهاند ميد بدقة (خامات، هدر، مصنعية، ربح) واحفظ وصفاتك وتابع أوامر الشغل.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#D97706',
    interactiveDemoType: 'calculator',
  },
  {
    key: 'artisan:inventory_purchases',
    kind: 'package',
    role: 'artisan',
    packageId: 'inventory_purchases',
    slug: 'inventory',
    path: '/go/artisan/inventory',
    shortLabelAr: 'باقة المخازن والمشتريات',
    titleAr: 'مخزن الخامات والمنتجات الجاهزة والمشتريات وسوق الموردين',
    headlineAr: 'امسك مخزن خاماتك ومشترياتك بيد من حديد — واعرف إيه اللي قرب يخلص قبل ما تقف الورشة',
    subheadlineAr: 'جرد خامات دقيق، مخزن للقطع الجاهزة، فواتير المشتريات وحسابات الموردين، ووصول مباشر لسوق موردين الشمساوية.',
    storyAr:
      'كم مرة وقفت شغل عشان خامة خلصت فجأة أو نسيت اشتريت الخامة بكام ومن أنهي مورد؟ باقة المخازن والمشتريات بتنظملك كل خاماتك وأرصدتك والقطع الجاهزة للبيع، وبتربط كل فاتورة شراء بالخزينة التأسيسية وحساب المورد.',
    problemPointsAr: [
      'بتكتشف إن خامة أساسية خلصت وقت ما يكون عندك أوردر مستعجل',
      'فواتير المشتريات الورقية بتضيع وبتنسى عليك كام للموردين',
      'مش عارف عندك كام قطعة جاهزة للتسليم الفوري في الورشة',
    ],
    highlightsAr: [
      'سجل «خاماتي» وجرد الأرصدة وتنبيهات حد إعادة الطلب الذكية',
      'حركة المخزن والجرد الفعلي + مخزن المنتجات تامة الصنع الجاهزة للبيع',
      'فواتير المشتريات وكشف حساب الموردين + خزينة تأسيسية مدمجة',
      'دخول مباشر لـ «سوق الموردين» لطلب الخامات بأسعار الجملة',
    ],
    ctaLabelAr: 'نظّم مخازن ومشتريات ورشتك',
    secondaryNoteAr: 'تتفعل مباشرة بمجرد التسجيل مع خطوات ترحيب مخصصة للمخازن',
    ogTitleAr: 'باقة المخازن والمشتريات للورش | منظومة الشمساوية',
    ogDescriptionAr: 'جرد خاماتك، مخزن المنتجات الجاهزة، فواتير الموردين وسوق الموردين في نظام واحد سهل.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#0284C7',
    interactiveDemoType: 'inventory',
  },
  {
    key: 'artisan:finance_crm',
    kind: 'package',
    role: 'artisan',
    packageId: 'finance_crm',
    slug: 'finance',
    path: '/go/artisan/finance',
    shortLabelAr: 'باقة الإدارة المالية والعملاء',
    titleAr: 'هلخصهالك + الخزائن المتعددة + المبيعات والفواتير + CRM العملاء',
    headlineAr: 'اعرف صافي ربحك الحقيقي كل يوم وامسك حساباتك وفواتيرك وعملاءك في شاشة واحدة',
    subheadlineAr: 'خزينة كاش، إنستاباي، فودافون كاش وبنك — مبيعات، فواتير، مرتجعات، مصروفات، أصول، وملف كامل لكل عميل.',
    storyAr:
      'الفلوس اللي بتدخل الدرج غير صافي ربحك! باقة الإدارة المالية والعملاء بتفصلك الإيرادات عن المصاريف، تتابعلك الكاش وإنستاباي والمحافظ والآجل، تطبعلك فواتير شيك لعملائك، وتديك شاشة «هلخصهالك» تقولك وضع ورشتك المالي في 5 ثواني.',
    problemPointsAr: [
      'الفلوس بتدخل وتخرج بين الكاش وإنستاباي ومش عارف كسبت كام صافي آخر الشهر',
      'بتنسى العملاء اللي عليهم باقي فلوس أو طلبوا إيه قبل كده',
      'عايز تقارير أرباح ومصروفات واضحة بدون ما تكون محاسب قانوني',
    ],
    highlightsAr: [
      'شاشة «هلخصهالك» التنفيذية لمتابعة المبيعات والسيولة والأرباح بنظرة واحدة',
      'خزائن متعددة (كاش / إنستاباي / محفظة إلكترونية / بنك) وتسجيل المصروفات والأصول',
      'فواتير بيع احترافية جاهزة للطباعة أو المشاركة + إدارة المرتجعات',
      'نظام عملاء (CRM) يحفظ تاريخ طلبات ومدفوعات كل عميل',
    ],
    ctaLabelAr: 'ابدأ ضبط حسابات ورشتك الآن',
    secondaryNoteAr: 'حسابات واضحة باللهجة المصرية بدون تعقيد محاسبي',
    ogTitleAr: 'باقة الإدارة المالية والعملاء للورش | منظومة الشمساوية',
    ogDescriptionAr: 'خزائن متعددة، فواتير، أرباح صافية، وملف كامل لكل عميل في شاشة واحدة سهلة.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#4F46E5',
    interactiveDemoType: 'finance',
  },
  {
    key: 'artisan:hr_pos_branches',
    kind: 'package',
    role: 'artisan',
    packageId: 'hr_pos_branches',
    slug: 'team',
    path: '/go/artisan/team',
    shortLabelAr: 'باقة فريق العمل والأجور',
    titleAr: 'إدارة الصنايعية والموظفين واليوميات والسلف والرواتب',
    headlineAr: 'نظّم فريق ورشتك ويوميات الصنايعية والسلف والرواتب بدون أي لخبطة',
    subheadlineAr: 'ملف كامل لكل صنايعي أو مساعد، حضور ويوميات، سلف ومكافآت، وربط تلقائي بالخزينة.',
    storyAr:
      'لما ورشتك تكبر ويشتغل معاك صنايعية أو مساعدين، حساب اليوميات والسلف آخر الأسبوع ممكن يعمل مشاكل ويضيع حقك أو حقهم. باقة فريق العمل بتسجل كل يومية وكل سلفة بضغطة وتصفي الحساب آخر الشهر بدقة وشفافية كاملة.',
    problemPointsAr: [
      'نسيان السلف والخصومات واليوميات في الدفاتر الورقية',
      'تضييع وقت طويل كل أسبوع أو شهر في تصفية حسابات الفريق',
      'عدم ربط الأجور بتكاليف الورشة الحقيقية',
    ],
    highlightsAr: [
      'ملفات كاملة للصنايعية وفريق العمل (بالقطعة / باليومية / بالشهر)',
      'تسجيل الحضور والانصراف واليوميات والسلف والعمولات بسهولة',
      'كشف تصفية راتب واضح ومربوط تلقائياً مع مصروفات الورشة',
    ],
    ctaLabelAr: 'نظّم فريق عمل ورشتك الآن',
    secondaryNoteAr: 'مصممة خصيصاً لطبيعة الورش والحرف اليدوية في مصر',
    ogTitleAr: 'باقة فريق العمل والأجور للورش | منظومة الشمساوية',
    ogDescriptionAr: 'إدارة الصنايعية والموظفين، اليوميات، السلف، والرواتب بدقة وبدون دفاتر ورقية.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#7C3AED',
    interactiveDemoType: 'team',
  },
  {
    key: 'artisan:ai_assistants',
    kind: 'package',
    role: 'artisan',
    packageId: 'ai_assistants',
    slug: 'ai',
    path: '/go/artisan/ai',
    shortLabelAr: 'باقة المساعد الذكي (صقر وشموسة)',
    titleAr: 'صقر الشمساوية + شموسة مديرة أعمالك الذكية',
    headlineAr: 'خلّي عندك مستشار هندسي ومديرة أعمال ذكية معاك 24 ساعة في ورشتك',
    subheadlineAr: 'صقر يحلل صور منتجاتك ويصمملك بوستات إعلانية، وشموسة ترشدك خطوة بخطوة جوه المنظومة.',
    storyAr:
      'مع باقة الذكاء الاصطناعي تقدر تفعل صقر أو شموسة أو الاثنين معاً حسب احتياجك. صقر يقدر يشوف صورة قطعتك ويحسبلك خاماتها ويصمملك بوست بيعي جاهز لإنستجرام وفيسبوك بـ QR متجرك، وشموسة بتجاوبك على كل سؤال وتدلك على أسرع طريق لكل شاشة.',
    problemPointsAr: [
      'محتاج حد يساعدك تصمم بوستات تسويقية شيك لمنتجاتك بدون مصمم جرافيك',
      'عايز استشارات سريعة في التسعير وتقليل الهدر وزيادة المبيعات',
      'محتاج دليل ذكي يرد عليك فوراً بالعامية المصرية جوه البرنامج',
    ],
    highlightsAr: [
      'ميزة «صمّم لي بوست» التجارية الجاهزة بمقاس 1:1 و 9:16 و QR مباشر لمنتجك',
      'تحليل صور المنتجات بالذكاء الاصطناعي مع «صقر الشمساوية»',
      '«شموسة مديرة أعمالك» للإرشاد الذكي والبحث السريع جوه كل أدواتك',
      'تقدر تختار تشغيل صقر فقط أو شموسة فقط أو الاثنين معاً',
    ],
    ctaLabelAr: 'فعّل صقر وشموسة لورشتك الآن',
    secondaryNoteAr: 'مجاناً لفترة الإطلاق · تقدر تخصص اختيارك بين صقر وشموسة في أي وقت',
    ogTitleAr: 'باقة المساعد الذكي (صقر وشموسة AI) | منظومة الشمساوية',
    ogDescriptionAr: 'صمّم بوستاتك الإعلانية، حلل تسعيرك مع صقر، واستمتع بإرشاد شموسة الذكي لورشتك.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#E11D48',
    interactiveDemoType: 'falcon',
  },

  // ── 7 باقات الموردين والتجار ──
  {
    key: 'supplier:core_free',
    kind: 'package',
    role: 'supplier',
    packageId: 'core_free',
    slug: 'start',
    path: '/go/supplier/start',
    shortLabelAr: 'الباقة الأساسية للمورد',
    titleAr: 'صفحتك الشخصية كمورد معتمد + عيلة الشمساوية (مجانية للأبد)',
    headlineAr: 'سجّل حضورك كمورّد خامات معتمد وسط آلاف الورش والفنانين — مجاناً للأبد',
    subheadlineAr: 'صفحة تعريفية احترافية لنشاطك وفروعك، معرض توريداتك، وتواصل مباشر داخل مجتمع عيلة الشمساوية.',
    storyAr:
      'ابدأ تواجدك الرقمي كمورد خامات وأدوات للحرفيين بدون أي تكلفة. الباقة الأساسية بتفتحلك صفحتك الشخصية كمورد، تعرض فيها تخصصاتك وعناوينك وتوريداتك، وتتفاعل مباشرة مع أصحاب الورش اللي بيدوروا على خاماتك كل يوم.',
    problemPointsAr: [
      'الورش والفنانين مش عارفين يوصلوا لعناوين فروعك وتخصص خاماتك بسهولة',
      'بتعتمد على الإعلانات المدفوعة بس عشان توصل لعملاء جدد من أصحاب الورش',
    ],
    highlightsAr: [
      'صفحة مورد شخصية تعرض تخصصك، فروعك، معرض خاماتك ومشاركاتك',
      'تواجد مباشر داخل مجتمع «عيلة الشمساوية» وسط عملائك المستهدفين',
      'مجانية للأبد وتقدر توسعها لمتجر وكاشير ومخازن في أي وقت',
    ],
    ctaLabelAr: 'سجّل كمورد مجاناً الآن',
    secondaryNoteAr: 'مجانية للأبد · مصممة خصيصاً لموردي الخامات والأدوات',
    ogTitleAr: 'الباقة الأساسية للموردين والتجار | منظومة الشمساوية',
    ogDescriptionAr: 'انضم كمورد خامات معتمد وسط مجتمع الورش والفنانين في مصر مجاناً للأبد.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#059669',
    interactiveDemoType: 'profile',
  },
  {
    key: 'supplier:storefront_catalog',
    kind: 'package',
    role: 'supplier',
    packageId: 'storefront_catalog',
    slug: 'store',
    path: '/go/supplier/store',
    shortLabelAr: 'باقة متجر المورد وكتالوج الخامات',
    titleAr: 'متجر مورد إلكتروني عالمي + كتالوج جملة وقطاعي + سوق الموردين',
    headlineAr: 'اعرض كل خاماتك بأسعار الجملة والقطاعي في متجر إلكتروني خاص بيك واستقبل طلبيات الورش 24 ساعة',
    subheadlineAr: '74 سمة متجر عالمية، كتالوج خامات منظم بالأقسام والشرائح، وظهور مباشر داخل «سوق الموردين B2B».',
    storyAr:
      'بدل ما ترد على مئات رسايل "بكام الكيلو وبكام الجملة؟"، متجر المورد على الشمساوية بيعرض كل أصنافك بأسعار القطاعي وشرائح الجملة، وبيخلي أي ورشة تطلب طلبيتها أونلاين بضغطة واحدة وتوصلك منظمة جاهزة للتجهيز.',
    problemPointsAr: [
      'تحديث قوائم الأسعار وإرسالها للورش على واتساب بياخد مجهود يومي ضخم',
      'طلبيات التوريد بتتوه بين المكالمات والرسائل ومفيش تتبع واضح',
    ],
    highlightsAr: [
      'متجر إلكتروني مستقل باسم شركتك مع 74 سمة عالمية ورابط مباشر + QR',
      'كتالوج خامات يدعم أسعار الجملة والقطاعي والحد الأدنى للطلب',
      'ظهور فوري في «سوق الموردين» أمام جميع الورش المشتركة في المنظومة',
      'إدارة كاملة لطلبيات التوريد (أوردراتي) وأكواد الخصم والبانرات',
    ],
    ctaLabelAr: 'افتح متجر الموردين الآن',
    secondaryNoteAr: 'مجاناً لفترة الإطلاق · فعّل متجرك وكتالوجك في دقائق',
    ogTitleAr: 'باقة متجر المورد وكتالوج الخامات | منظومة الشمساوية',
    ogDescriptionAr: 'متجر إلكتروني للموردين بأسعار الجملة والقطاعي وظهور مباشر في سوق الموردين B2B.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#EA580C',
    interactiveDemoType: 'storefront',
  },
  {
    key: 'supplier:production_pricing',
    kind: 'package',
    role: 'supplier',
    packageId: 'production_pricing',
    slug: 'pricing',
    path: '/go/supplier/pricing',
    shortLabelAr: 'باقة التسعير المرن والدليل الموحد',
    titleAr: 'الدليل الموحد للخامات وشرائح التسعير المرنة للموردين',
    headlineAr: 'وحّد أكواد خاماتك واضبط شرائح الجملة والقطاعي بدقة واحترافية',
    subheadlineAr: 'دليل خامات قياسي، تسعير مرن حسب الكمية، وأدلة تشغيل يومية لفريق التوريد.',
    storyAr:
      'التكويد الموحد بيخلي الورش تلاقي خاماتك بسرعة في البحث وتقارن وتطلب فوراً. الباقة بتديك تحكم ذكي في شرائح الأسعار والوحدات (كيلو، جرام، متر، لفة، كرتونة) عشان تبيع بمرونة وتضمن هامش ربحك.',
    problemPointsAr: [
      'تضارب أسماء ووحدات الخامات بين الكتالوج والمخزن وطلبات العملاء',
      'صعوبة ضبط شرائح خصم الجملة للكميات الكبيرة بسرعة',
    ],
    highlightsAr: [
      'دليل الخامات الموحد والتكويد القياسي للأصناف والوحدات',
      'إعداد شرائح تسعير متعددة حسب الكمية والحد الأدنى للطلب',
      'أدلة تشغيل وتنظيم يومية سهلة لفريق المبيعات والتجهيز',
    ],
    ctaLabelAr: 'فعّل التسعير المرن لمتجرك',
    secondaryNoteAr: 'تنظيم فوري لكتالوجك وشرائح أسعارك',
    ogTitleAr: 'باقة التسعير المرن والدليل الموحد للموردين | منظومة الشمساوية',
    ogDescriptionAr: 'توحيد أكواد الخامات وضبط شرائح الجملة والقطاعي بدقة لموردي الخامات.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#D97706',
    interactiveDemoType: 'calculator',
  },
  {
    key: 'supplier:inventory_purchases',
    kind: 'package',
    role: 'supplier',
    packageId: 'inventory_purchases',
    slug: 'warehouse',
    path: '/go/supplier/warehouse',
    shortLabelAr: 'باقة المخزن المركزي والمشتريات',
    titleAr: 'المخزن المركزي وجرد الخامات والوحدات الكبرى والصغرى للمورد',
    headlineAr: 'راقب كل كيلو وكرتونة في مخزنك المركزي وتابع التحويلات والفواتير لحظة بلحظة',
    subheadlineAr: 'جرد بالوحدة الكبرى والصغرى، تحويلات بين المخازن والفروع، وخزينة تأسيسية لإثبات التوريدات.',
    storyAr:
      'لما تشتغل بالكيلو واللفة والكرتونة في نفس الوقت، المخزن بيحتاج نظام فاهم طبيعة تجارة الخامات. باقة المخزن المركزي بتجردلك كل وحدة بدقة وتنبهك بالنواقص وتربط مشترياتك بخزينتك التأسيسية.',
    problemPointsAr: [
      'عجز المخزون وضياع الكميات بين الكراتين والبيع بالوحدة الصغرى',
      'عدم معرفة الرصيد الفعلي المتاح قبل تأكيد طلبيات الورش الكبيرة',
    ],
    highlightsAr: [
      'إدارة المخزن المركزي والجرد الدقيق بالوحدة الكبرى والصغرى',
      'تتبع تحويلات البضاعة وتوريدات الشراء لحظياً',
      'خزينة تأسيسية مدمجة لإثبات المشتريات والمدفوعات',
    ],
    ctaLabelAr: 'فعّل إدارة المخزن المركزي الآن',
    secondaryNoteAr: 'تحكم كامل في أرصدة مخازنك من الموبايل أو الكمبيوتر',
    ogTitleAr: 'باقة المخزن المركزي والمشتريات للموردين | منظومة الشمساوية',
    ogDescriptionAr: 'جرد مخازن الخامات بالوحدة الكبرى والصغرى ومتابعة التحويلات والسيولة.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#0284C7',
    interactiveDemoType: 'inventory',
  },
  {
    key: 'supplier:finance_crm',
    kind: 'package',
    role: 'supplier',
    packageId: 'finance_crm',
    slug: 'finance',
    path: '/go/supplier/finance',
    shortLabelAr: 'باقة المالية وعملاء الجملة للمورد',
    titleAr: 'هلخصهالك للمورد + خزائن متعددة + كشوف حساب الورش والآجل',
    headlineAr: 'امسك مديونيات الورش والتحصيلات وكشف حساب كل عميل جملة بدقة تامة',
    subheadlineAr: 'خزائن متعددة (كاش / إنستاباي / بنك)، متابعة الآجل، طلبيات التوريد، وتقارير صافي الربح.',
    storyAr:
      'في شغل الموردين، الحساب الآجل وتعدد التحويلات بين الكاش والبنك وإنستاباي ممكن يضيعوا عليك آلاف الجنيهات لو مش متسجلين صح. الباقة المالية بتديك كشف حساب لحظي لكل ورشة وتوضحلك صافي السيولة والأرباح كل يوم.',
    problemPointsAr: [
      'متابعة حسابات الآجل والدفعات الجزئية للورش في دفاتر متفرقة',
      'صعوبة معرفة الربح الصافي بعد المصاريف والخصومات',
    ],
    highlightsAr: [
      'شاشة «هلخصهالك للمورد» لمتابعة المبيعات والسيولة والتحصيلات فوراً',
      'خزائن متعددة (كاش / إنستاباي / محفظة / بنك) وكشف حركة نقدية كامل',
      'ملف عملاء الورش والتجار مع كشف حساب ومديونيات آجل واضحة',
    ],
    ctaLabelAr: 'ابدأ الإدارة المالية لمتجرك',
    secondaryNoteAr: 'كل حساباتك وتحصيلاتك في مكان واحد آمن وسريع',
    ogTitleAr: 'باقة المالية وعملاء الجملة للموردين | منظومة الشمساوية',
    ogDescriptionAr: 'خزائن متعددة، كشوف حساب الورش والآجل، وتقارير الربحية لموردي الخامات.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#4F46E5',
    interactiveDemoType: 'finance',
  },
  {
    key: 'supplier:hr_pos_branches',
    kind: 'package',
    role: 'supplier',
    packageId: 'hr_pos_branches',
    slug: 'pos',
    path: '/go/supplier/pos',
    shortLabelAr: 'باقة الفروع والكاشير POS والموظفين',
    titleAr: 'منظومة الفروع المتعددة وكاشير POS بالباركود وشؤون العاملين',
    headlineAr: 'شغّل فروعك بكاشير باركود فائق السرعة وتابع كل بائع ومخزن من موبايلك',
    subheadlineAr: 'كاشير نقاط بيع سريع (POS)، ربط الفروع والمخازن، شؤون العاملين، وتثبيت أجهزة الكاشير.',
    storyAr:
      'مصممة لمحلات ومراكز التوريد اللي عندها زحمة بيع أو أكتر من فرع. شاشة كاشير سريعة جداً بالباركود بدون صور تبطئ الجهاز، مع ربط فوري بالمخزن والفرع وصلاحيات الموظفين والورديات.',
    problemPointsAr: [
      'بطء إصدار الفواتير وقت زحمة العملاء في المحل أو الفرع',
      'صعوبة مراقبة مبيعات وأرصدة أكتر من فرع في نفس الوقت',
    ],
    highlightsAr: [
      'كاشير نقاط بيع فائق السرعة (POS) يدعم الباركود والطباعة الحرارية',
      'إدارة الفروع المتعددة وتحويلات المخزون بينها لحظياً',
      'شؤون الموظفين والبائعين + وضع تثبيت جهاز الكاشير (Kiosk Lock)',
    ],
    ctaLabelAr: 'فعّل منظومة الفروع والكاشير POS',
    secondaryNoteAr: 'يعمل بسلاسة على الكمبيوتر والتابلت والموبايل',
    ogTitleAr: 'باقة الفروع وكاشير POS والموظفين للموردين | منظومة الشمساوية',
    ogDescriptionAr: 'كاشير باركود سريع POS، إدارة الفروع المتعددة، المخزن المركزي، والموظفين في نظام واحد.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#7C3AED',
    interactiveDemoType: 'team',
  },
  {
    key: 'supplier:ai_assistants',
    kind: 'package',
    role: 'supplier',
    packageId: 'ai_assistants',
    slug: 'ai',
    path: '/go/supplier/ai',
    shortLabelAr: 'باقة المساعد الذكي للمورد',
    titleAr: 'صقر الشمساوية + شموسة AI لتحليل مبيعات الخامات والتسويق',
    headlineAr: 'زوّد مبيعات توريداتك بمساعد ذكي يصمم بوستات خاماتك ويحلل الأصناف الأكثر طلباً',
    subheadlineAr: 'صقر يصمم عروض الجملة وبوستاتك التجارية، وشموسة تتابع معاك المنظومة وتجاوب فريقك فوراً.',
    storyAr:
      'وفّر وقت التسويق والتحليل مع ثنائي الذكاء الاصطناعي في الشمساوية. صقر بيجهزلك بوستات إعلانية لخاماتك وعروض الجملة بـ QR متجرك، وشموسة بترشدك لأسرع طريقة لإدارة الفروع والطلبات.',
    problemPointsAr: [
      'عايز تروّج لخاماتك وعروض الجملة يومياً ببوستات احترافية بدون تعب',
      'محتاج متابعة ذكية للنواقص والأصناف الأكثر حركة',
    ],
    highlightsAr: [
      'أداة «صمّم لي بوست» التجارية لعروض الخامات بـ QR متجرك',
      'تحليل حركة الأصناف واقتراحات التسعير التنافسي مع «صقر»',
      '«شموسة» للإرشاد الذكي الفوري لفريق متجرك',
    ],
    ctaLabelAr: 'فعّل صقر وشموسة لمتجر التوريد',
    secondaryNoteAr: 'اختار تشغيل صقر أو شموسة أو الاثنين معاً بحرية كاملة',
    ogTitleAr: 'باقة المساعد الذكي للموردين (صقر وشموسة AI) | منظومة الشمساوية',
    ogDescriptionAr: 'تصميم بوستات عروض الخامات وتحليل المبيعات والنواقص بالذكاء الاصطناعي.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#E11D48',
    interactiveDemoType: 'falcon',
  },
];

export const STANDALONE_FUNNELS_CATALOG: Record<StandaloneFunnelKey, PackageFunnelDefinition> = {
  free_calculator: {
    key: 'standalone:free_calculator',
    kind: 'standalone',
    role: 'artisan',
    packageId: 'production_pricing',
    slug: 'free-calculator',
    path: '/free-calculator',
    shortLabelAr: 'حاسبة التسعير المجانية التفاعلية',
    titleAr: 'حاسبة تسعير الهاند ميد المجانية — احسب سعرك العادل في 60 ثانية',
    headlineAr: 'احسب تكلفة قطعتك اليدوية وسعّرها صح مجاناً — بدون تسجيل دخول',
    subheadlineAr: 'أداة تفاعلية مجانية من منظومة الشمساوية تحسبلك الخامات والهدر والوقت والمصاريف وتطلعلك سعر الجملة والقطاعي وصافي الربح فوراً.',
    storyAr:
      'جرّب الحاسبة دلوقتي حالا على أول قطعة في دماغك! هتمشي معاك خطوة بخطوة وتنورلك كل خانة، ولو عجبتك النتيجة تقدر بضغطة واحدة تحفظها وتضيفها لكتالوج ورشتك داخل منظومة الشمساوية.',
    problemPointsAr: [
      'تسعير الهاند ميد بالتخمين بيضيع تعبك وياكل أرباحك',
      'نسيان نسبة الهدر والتغليف والشغل اليدوي بيخلي السعر أقل من التكلفة الحقيقية',
    ],
    highlightsAr: [
      'تشتغل فوراً بدون تسجيل أو اشتراك',
      'تحسب الخامات + الهدر % + ساعات الشغل + مصاريف التغليف والورشة',
      'تطلعلك سعر القطاعي العادل + سعر الجملة المقترح + صافي الربح للقطعة ولـ 10 قطع',
      'حفظ النتيجة بضغطة واحدة داخل ورشتك وكتالوجك على منظومة الشمساوية',
    ],
    ctaLabelAr: 'احفظ النتيجة في كتالوجك مجاناً',
    secondaryNoteAr: 'هدية مجانية لكل فناني وحرفيي مصر والوطن العربي من منظومة الشمساوية',
    ogTitleAr: 'حاسبة تسعير الهاند ميد المجانية | منظومة الشمساوية',
    ogDescriptionAr: 'احسب تكلفة قطعتك اليدوية (خامات، هدر، وقت، تغليف، ربح) واعرف السعر العادل فوراً بدون تسجيل.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#EA580C',
    interactiveDemoType: 'calculator',
  },
  falcon: {
    key: 'standalone:falcon',
    kind: 'standalone',
    role: 'artisan',
    packageId: 'ai_assistants',
    aiChoices: ['falcon'],
    slug: 'falcon',
    path: '/go/falcon',
    shortLabelAr: 'صقر الشمساوية AI (مستقل)',
    titleAr: 'صقر الشمساوية — مستشارك الذكي للتسعير وتصميم بوستات البيع',
    headlineAr: 'خلّي «صقر الشمساوية» يصمملك بوستات بيعية ويحلل تسعير منتجاتك بالصور في ثواني',
    subheadlineAr: 'مستشار هندسي وتسويقي متكامل: ارفع صورة قطعتك يقدّر خاماتها، واصنع بوست إعلاني جاهز بـ QR متجرك بضغطة زر.',
    storyAr:
      'صقر الشمساوية معمول مخصوص للفنانين والموردين اللي عايزين شغل تسويق وتسعير سريع واحترافي. من غير برامج تصميم معقدة، صقر بيديك 3 قوالب تجارية شيك (مربع لفيسبوك وإنستجرام وطولي للستوري والريلز) مع كابشن بيعي مصري جاهز وكود QR لمتجرك.',
    problemPointsAr: [
      'التصميم على برامج الجرافيك بياخد ساعات ومش دايماً بيطلع احترافي',
      'كتابة بوست بيعي يجذب العميل ويشرح قيمة الشغل اليدوي بتاخد وقت',
    ],
    highlightsAr: [
      'أداة «صمّم لي بوست» التجارية (1:1 و 9:16) بـ 3 قوالب فخمة و QR مباشر لرابط القطعة',
      'استوديو تحليل الصور وتقدير الخامات والكميات والتسعير الذكي',
      'تصدير بجودة عالية PNG أو جودة متوسطة سريعة JPEG جاهزة للنشر فوراً',
      'يعمل بشكل مستقل داخل حسابك بدون ما تحتاج تشترك في المنظومة كلها',
    ],
    ctaLabelAr: 'ابدأ مع صقر الشمساوية الآن',
    secondaryNoteAr: 'يتفعل صقر تلقائياً فور دخولك بدون أي شاشات بيع إضافية',
    ogTitleAr: 'صقر الشمساوية AI — صمّم بوستاتك وحلّل تسعيرك | منظومة الشمساوية',
    ogDescriptionAr: 'ارفع صورة منتجك وخلّي صقر يصمملك بوست تجاري بـ QR متجرك ويحلل تكاليفك في ثواني.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#C2410C',
    interactiveDemoType: 'falcon',
  },
  shamousa: {
    key: 'standalone:shamousa',
    kind: 'standalone',
    role: 'artisan',
    packageId: 'ai_assistants',
    aiChoices: ['shamousa'],
    slug: 'shamousa',
    path: '/go/shamousa',
    shortLabelAr: 'شموسة مديرة أعمالك AI (مستقل)',
    titleAr: 'شموسة مديرة أعمالك — اسألها عن أي حاجة في ورشتك والمنظومة',
    headlineAr: 'اتعرّف على «شموسة» مديرة أعمالك الذكية.. وجرّب تتكلم معاها دلوقتي!',
    subheadlineAr: 'شموسة فاهمة كل شبر في منظومة الشمساوية: بتجاوبك بالعامية المصرية، ترشحلك الباقة المناسبة، وتساعدك في شغلك اليومي.',
    storyAr:
      'شموسة مش مجرد شات بوت عادي — دي مديرة أعمالك اللي فاهمة شغل الورش والموردين في مصر. جرب تسألها دلوقتي تحت عن التسعير أو المتجر الإلكتروني أو الباقات أو المكافآت، ولما تسجل هتلاقيها معاك جوه حسابك تنظم شغلك أول بأول.',
    problemPointsAr: [
      'عايز تفهم المنظومة بتعمل إيه بالظبط قبل ما تسجل وتضيع وقتك',
      'محتاج مساعد سريع جوه شغلك يجاوبك بالعامية ويدلك على كل أداة بضغطة',
    ],
    highlightsAr: [
      'جرّب التحدث مع شموسة مباشرة من الصفحة دي قبل ما تسجل',
      'تشرحلك كل باقة في المنظومة وتقترحلك أنسب بداية لحرفتك أو تجارتك',
      'تشتغل بذكاء على قد باقاتك المفعّلة جوه حسابك وتتابع خطواتك اليومية',
    ],
    ctaLabelAr: 'فعّل شموسة مديرة أعمالك الآن',
    secondaryNoteAr: 'تتفعل شموسة تلقائياً في حسابك بمجرد التسجيل',
    ogTitleAr: 'شموسة مديرة أعمالك الذكية | منظومة الشمساوية',
    ogDescriptionAr: 'جرّب تتكلم مع شموسة الآن وتعرّف على أسرار إدارة ورشتك ومتجرك داخل منظومة الشمساوية.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#D97706',
    interactiveDemoType: 'shamousa',
  },
  main: {
    key: 'standalone:main',
    kind: 'standalone',
    role: 'artisan',
    slug: 'main',
    path: '/',
    shortLabelAr: 'المنظومة الرئيسية (الصفحة الأولى)',
    titleAr: 'منظومة الشمساوية — منصة إدارة الورش والمتاجر والموردين',
    headlineAr: 'منظومة الشمساوية الشاملة للفنانين والورش والموردين',
    subheadlineAr: 'فصّل اشتراكك بمزاجك وابدأ بإدارة ورشتك ومتجرك الإلكتروني وحساباتك من مكان واحد.',
    storyAr: 'المنصة المصرية الأولى لإدارة ورش الهاند ميد ومتاجر الحرفيين وموردي الخامات.',
    problemPointsAr: [],
    highlightsAr: [],
    ctaLabelAr: 'دخول المنظومة',
    secondaryNoteAr: '',
    ogTitleAr: 'منظومة الشمساوية — alSHamsawiyah | إدارة الورش والمتاجر والموردين',
    ogDescriptionAr: 'منظومة متكاملة لإدارة ورش الحرف اليدوية، تسعير المنتجات، متجر إلكتروني بـ 74 سمة، وسوق الموردين.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#EA580C',
    interactiveDemoType: 'profile',
  },
  market: {
    key: 'standalone:market',
    kind: 'standalone',
    role: 'artisan',
    slug: 'market',
    path: '/market',
    shortLabelAr: 'سوق الشمساوية (للفنانين والعملاء)',
    titleAr: 'سوق الشمساوية — تسوّق إبداعات الورش والفنانين مباشرة',
    headlineAr: 'سوق الشمساوية للمنتجات اليدوية والإبداع المصري الأصيل',
    subheadlineAr: 'تصفّح مئات القطع اليدوية من ورش وفنانين معتمدين واطلب مباشرة من صانع القطعة.',
    storyAr: 'سوق مفتوح يجمع إبداعات فناني الشمساوية بأسعار المصنع والورشة.',
    problemPointsAr: [],
    highlightsAr: [],
    ctaLabelAr: 'تصفّح سوق الشمساوية',
    secondaryNoteAr: '',
    ogTitleAr: 'سوق الشمساوية | تسوّق منتجات الهاند ميد مباشرة من الورش',
    ogDescriptionAr: 'اكتشف منتجات يدوية أصلية من فنانين وورش مصرية معتمدة على سوق الشمساوية.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#EA580C',
    interactiveDemoType: 'storefront',
  },
  about: {
    key: 'standalone:about',
    kind: 'standalone',
    role: 'artisan',
    slug: 'about',
    path: '/about',
    shortLabelAr: 'صفحة من نحن — حكاية عيلة الشمساوية',
    titleAr: 'من نحن — حكاية عيلة الشمساوية',
    headlineAr: 'مش لازم تكون كبير علشان تبدأ كبير... المهم تلاقي اللي يقف في ضهرك.',
    subheadlineAr:
      'إحنا مش بنبني منصة... إحنا بنبني عيلة. عيلة كلنا في ضهر بعض.',
    storyAr:
      'قصة الشمس كرافت وتايجوس ورؤية المهندس حسام بسيوني لبناء مجتمع حقيقي يجمع الفنانين وأصحاب الورش والموردين.',
    problemPointsAr: [],
    highlightsAr: [],
    ctaLabelAr: 'يشرفنا تكون عضو في عيلة الشمساوية',
    secondaryNoteAr: '',
    ogTitleAr: 'من نحن | حكاية عيلة الشمساوية — كلنا في ضهر بعض',
    ogDescriptionAr:
      'إحنا مش بنبني منصة... إحنا بنبني عيلة. عيلة كلنا في ضهر بعض. تعرّف على قصة الشمس كرافت وتايجوس ورؤية المهندس حسام بسيوني.',
    defaultImageUrl: '/assets/about/family-group-og.png',
    accentHex: '#EA580C',
    interactiveDemoType: 'profile',
  },
  suppliers_market: {
    key: 'standalone:suppliers_market',
    kind: 'standalone',
    role: 'supplier',
    slug: 'suppliers-market',
    path: '/suppliers-market',
    shortLabelAr: 'سوق الموردين (خامات الجملة B2B)',
    titleAr: 'سوق الموردين — خامات وأدوات الورش بأسعار الجملة',
    headlineAr: 'سوق موردي الخامات المعتمدين لورش وفناني الشمساوية',
    subheadlineAr: 'قارن أسعار الخامات واطلب بالجملة والقطاعي مباشرة من موردين موثوقين في مصر.',
    storyAr: 'حلقة الوصل المباشرة بين موردي الخامات وأصحاب الورش.',
    problemPointsAr: [],
    highlightsAr: [],
    ctaLabelAr: 'تصفّح سوق الموردين',
    secondaryNoteAr: '',
    ogTitleAr: 'سوق الموردين | خامات وأدوات الهاند ميد بالجملة — منظومة الشمساوية',
    ogDescriptionAr: 'اطلب خامات وأدوات ورشتك مباشرة من موردين معتمدين بأسعار الجملة والقطاعي.',
    defaultImageUrl: '/og-image.jpg',
    accentHex: '#0284C7',
    interactiveDemoType: 'inventory',
  },
};

export function getPackageFunnel(
  role: FunnelAudienceRole,
  packageId: SubscriptionPackageId
): PackageFunnelDefinition | undefined {
  return PACKAGE_FUNNELS_CATALOG.find((f) => f.role === role && f.packageId === packageId);
}

export function getPackageFunnelBySlug(
  role: FunnelAudienceRole,
  slug: string
): PackageFunnelDefinition | undefined {
  const clean = (slug || '').trim().toLowerCase();
  return PACKAGE_FUNNELS_CATALOG.find(
    (f) => f.role === role && (f.slug.toLowerCase() === clean || f.packageId?.toLowerCase() === clean)
  );
}

/**
 * دمج بيانات صفحة الهبوط الافتراضية مع أي تعديل حفظه السوبر أدمن من زر القلم ✏️
 */
export function resolveFunnelWithAdminOverride(
  funnel: PackageFunnelDefinition
): PackageFunnelDefinition & { customVideoUrl?: string; customOgImageUrl?: string } {
  const adminCfg = getStoredSubscriptionPackagesConfig();
  let override: PackageLandingOverride | undefined;

  if (funnel.kind === 'package' && funnel.packageId) {
    const pkgOv = adminCfg.packages?.[funnel.packageId];
    override = funnel.role === 'supplier' ? pkgOv?.landingSupplier : pkgOv?.landingArtisan;
  } else {
    const standaloneKey = funnel.key.replace(/^standalone:/, '');
    override = adminCfg.standaloneFunnels?.[standaloneKey];
  }

  // أيضاً نحدّث الاسم من إعدادات الباقة لو السوبر أدمن عدّل اسم الباقة
  let liveTitle = funnel.titleAr;
  if (funnel.kind === 'package' && funnel.packageId) {
    const pkgDef = getSubscriptionPackages(true).find((p) => p.id === funnel.packageId);
    if (pkgDef) {
      liveTitle =
        funnel.role === 'supplier' && pkgDef.supplierTitleAr ? pkgDef.supplierTitleAr : pkgDef.titleAr;
    }
  }

  return {
    ...funnel,
    titleAr: liveTitle,
    headlineAr: override?.headlineAr?.trim() || funnel.headlineAr,
    subheadlineAr: override?.subheadlineAr?.trim() || funnel.subheadlineAr,
    storyAr: override?.storyAr?.trim() || funnel.storyAr,
    ctaLabelAr: override?.ctaLabelAr?.trim() || funnel.ctaLabelAr,
    highlightsAr:
      Array.isArray(override?.highlightsAr) && override.highlightsAr.length > 0
        ? override.highlightsAr
        : funnel.highlightsAr,
    defaultImageUrl: override?.heroImageUrl?.trim() || funnel.defaultImageUrl,
    customOgImageUrl: override?.ogImageUrl?.trim() || override?.heroImageUrl?.trim() || undefined,
    customVideoUrl: override?.videoUrl?.trim() || undefined,
  };
}

export function buildPackageFunnelUrl(
  role: FunnelAudienceRole,
  packageId: SubscriptionPackageId,
  refCode?: string | null,
  origin?: string,
  referrerName?: string | null
): string {
  const base = (origin && origin.trim() ? origin.trim() : getPublicAppOrigin()).replace(/\/+$/, '');
  const slug =
    role === 'supplier'
      ? SUPPLIER_PACKAGE_SLUGS[packageId] || packageId
      : ARTISAN_PACKAGE_SLUGS[packageId] || packageId;
  const cleanRef = (refCode || '').trim();
  const cleanBy = (referrerName || '').trim().slice(0, 48);
  const params = new URLSearchParams();
  if (cleanRef) params.set('ref', cleanRef);
  if (cleanBy && cleanRef) params.set('by', cleanBy);
  const qs = params.toString();
  return `${base}/go/${role}/${slug}${qs ? `?${qs}` : ''}`;
}

export function buildStandaloneFunnelUrl(
  key: StandaloneFunnelKey,
  refCode?: string | null,
  origin?: string,
  referrerName?: string | null
): string {
  const base = (origin && origin.trim() ? origin.trim() : getPublicAppOrigin()).replace(/\/+$/, '');
  const def = STANDALONE_FUNNELS_CATALOG[key];
  const path = def?.path || '/';
  const cleanRef = (refCode || '').trim();
  const cleanBy = (referrerName || '').trim().slice(0, 48);
  const params = new URLSearchParams();
  if (cleanRef) params.set('ref', cleanRef);
  if (cleanBy && cleanRef) params.set('by', cleanBy);
  const qs = params.toString();
  return `${base}${path}${qs ? `?${qs}` : ''}`;
}

const PENDING_REF_BY_KEY = 'alshams_pending_ref_by_name';

export function captureReferrerNameFromCurrentUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const by = (params.get('by') || params.get('from') || params.get('inviter') || '').trim();
    if (by && by.length >= 2 && by.length <= 60) {
      localStorage.setItem(PENDING_REF_BY_KEY, by);
      return by;
    }
    // Only return persisted name if URL actually has ?ref= or ?by=
    if (params.get('ref') || params.get('invite') || params.get('code')) {
      return localStorage.getItem(PENDING_REF_BY_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

export interface FunnelInvitationCopy {
  isMemberReferral: boolean;
  badgeText: string;
  headlineText: string;
  subText: string;
}

export function buildFunnelInvitationCopy(input: {
  packageTitle: string;
  isAbout?: boolean;
  refCode?: string | null;
  referrerName?: string | null;
}): FunnelInvitationCopy {
  const cleanPkg = (input.packageTitle || 'منظومة الشمساوية').trim();
  const cleanRef = (input.refCode || '').trim();
  const cleanBy = (input.referrerName || '').trim();

  if (cleanBy) {
    return {
      isMemberReferral: true,
      badgeText: `دعوة خاصة من عيلة الشمساوية · كود ${cleanRef || 'العيلة'}`,
      headlineText: `يشرفني أنا «${cleanBy}» من عيلة الشمساوية إنك تنضم معانا ☀️`,
      subText: input.isAbout
        ? `أنا في انتظارك تتعرف على حكاية عيلتنا وتنضم معانا — عيلة كلنا في ضهر بعض.`
        : `أنا في انتظارك تنضم معانا وتستفيد من ${cleanPkg} — عيلة كلنا في ضهر بعض.`,
    };
  }

  if (cleanRef) {
    return {
      isMemberReferral: true,
      badgeText: `دعوة خاصة من عضو في عيلة الشمساوية · كود ${cleanRef}`,
      headlineText: `يشرفني كعضو في عيلة الشمساوية إنك تنضم معانا ☀️`,
      subText: input.isAbout
        ? `عيلتك في انتظارك — تعرّف على حكايتنا وانضم لبيت الحرفيين والموردين.`
        : `في انتظارك تنضم معانا وتستفيد من ${cleanPkg} — عيلة كلنا في ضهر بعض.`,
    };
  }

  return {
    isMemberReferral: false,
    badgeText: 'دعوة رسمية من منظومة الشمساوية',
    headlineText: input.isAbout
      ? 'يشرفنا تكون عضو في عيلة الشمساوية ☀️'
      : `يشرفنا انضمامك لـ ${cleanPkg} — منظومة الشمساوية ☀️`,
    subText: input.isAbout
      ? 'إحنا مش بنبني منصة... إحنا بنبني عيلة كلنا في ضهر بعض.'
      : 'عيلتك في انتظارك — ابدأ مجاناً وفصّل أدواتك على قد شغلك.',
  };
}

export function buildPersonalizedShareMessage(input: {
  packageTitle: string;
  url: string;
  isAbout?: boolean;
  refCode?: string | null;
  referrerName?: string | null;
}): string {
  const copy = buildFunnelInvitationCopy(input);
  return `${copy.headlineText}\n${copy.subText}\n${input.url}`;
}

// ── Pending Funnel Signup Intent (للتفعيل السلس التلقائي بدون شاشة بيع مزعجة بعد التسجيل) ──
const FUNNEL_INTENT_KEY = 'alshams_pending_funnel_signup_intent_v1';
const PENDING_REF_CODE_KEY = 'alshams_pending_ref_code';

export interface SavedFreeCalcDraft {
  productName: string;
  craftType: string;
  materialsCost: number;
  wastePercent: number;
  laborHours: number;
  hourlyRate: number;
  overheadCost: number;
  profitMarginPercent: number;
  unitCost: number;
  retailPrice: number;
  wholesalePrice: number;
  netProfitPerUnit: number;
  createdAt: string;
}

export interface PendingFunnelSignupIntent {
  role: FunnelAudienceRole;
  packageId: SubscriptionPackageId;
  aiChoices?: AiAssistantChoice[];
  refCode?: string;
  sourceFunnelKey: string;
  savedCalcDraft?: SavedFreeCalcDraft;
  createdAt: string;
}

export function savePendingFunnelSignupIntent(intent: Omit<PendingFunnelSignupIntent, 'createdAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PendingFunnelSignupIntent = {
      ...intent,
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(FUNNEL_INTENT_KEY, JSON.stringify(payload));
    if (intent.refCode && intent.refCode.trim()) {
      localStorage.setItem(PENDING_REF_CODE_KEY, intent.refCode.trim().toUpperCase());
    }
  } catch {}
}

export function peekPendingFunnelSignupIntent(): PendingFunnelSignupIntent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FUNNEL_INTENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingFunnelSignupIntent;
    if (!parsed || !parsed.packageId) return null;
    // تنتهي صلاحية النية بعد 24 ساعة حتى لا تؤثر على جلسات قديمة
    const ageMs = Date.now() - (Date.parse(parsed.createdAt || '') || 0);
    if (ageMs > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(FUNNEL_INTENT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function consumePendingFunnelSignupIntent(): PendingFunnelSignupIntent | null {
  const intent = peekPendingFunnelSignupIntent();
  if (intent && typeof window !== 'undefined') {
    try {
      localStorage.removeItem(FUNNEL_INTENT_KEY);
    } catch {}
  }
  return intent;
}

export function captureReferralCodeFromCurrentUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const ref = (params.get('ref') || params.get('invite') || params.get('code') || '').trim();
    if (ref && ref.length >= 3 && ref.length <= 40) {
      localStorage.setItem(PENDING_REF_CODE_KEY, ref.toUpperCase());
      return ref.toUpperCase();
    }
    return localStorage.getItem(PENDING_REF_CODE_KEY);
  } catch {
    return null;
  }
}

/**
 * مولّد صورة مشاركة (1200×630 JPEG) بلوجو منظومة الشمساوية الرسمي (/og-image.jpg) + شريط واضح يحمل اسم الباقة بالعربي
 * يُستخدم داخل محرر السوبر أدمن (زر القلم ✏️) لتوليد صورة OG مخصصة لكل باقة بضغطة واحدة.
 */
export async function generateBrandedPackageOgDataUrl(input: {
  titleAr: string;
  subtitleAr?: string;
  accentHex?: string;
  baseImageUrl?: string;
}): Promise<string> {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const accent = input.accentHex || '#EA580C';

  // الخلفية الداكنة الملكية للمنظومة
  ctx.fillStyle = '#0C1427';
  ctx.fillRect(0, 0, W, H);

  // تحميل صورة الشعار الرسمية لمنظومة الشمساوية
  const imgUrl = input.baseImageUrl || '/og-image.jpg';
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });
    // نرسم الصورة الأساسية في الجزء العلوي 430px بتناسب نظيف
    const topH = 420;
    const scale = Math.max(W / img.width, topH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = (W - drawW) / 2;
    const dy = (topH - drawH) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, topH);
    ctx.clip();
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();

    // تدرج ناعم للربط بين الصورة وشريط اسم الباقة السفلي
    const grad = ctx.createLinearGradient(0, topH - 95, 0, topH + 15);
    grad.addColorStop(0, 'rgba(12, 20, 39, 0)');
    grad.addColorStop(1, '#0C1427');
    ctx.fillStyle = grad;
    ctx.fillRect(0, topH - 95, W, 115);
  } catch {
    // Fallback gradient if image fails to load
    const fallbackGrad = ctx.createLinearGradient(0, 0, W, 420);
    fallbackGrad.addColorStop(0, '#132040');
    fallbackGrad.addColorStop(1, '#0C1427');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, W, 420);
  }

  // شريط لوني علوي نحيف لهوية الباقة
  ctx.fillStyle = accent;
  ctx.fillRect(0, 420, W, 6);

  // اسم الباقة بالعربي بخط عريض واضح وسط الشريط السفلي
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 44px Cairo, Tajawal, sans-serif';
  const cleanTitle = (input.titleAr || 'منظومة الشمساوية').slice(0, 56);
  ctx.fillText(cleanTitle, W / 2, 495, W - 100);

  if (input.subtitleAr) {
    ctx.fillStyle = '#F7F3EA';
    ctx.font = '600 26px Cairo, Tajawal, sans-serif';
    ctx.fillText(input.subtitleAr.slice(0, 74), W / 2, 560, W - 120);
  }

  // علامة صغيرة نظيفة للمنظومة في الركن السفلي
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 18px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('alshamsawya.egcraft.workers.dev', 36, 604);

  return canvas.toDataURL('image/jpeg', 0.86);
}
