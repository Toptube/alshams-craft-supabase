import { StorefrontThemeSpec } from '../lib/storefrontThemes';

export const THEME_PREVIEW_ASSETS = {
  heroCeramic: '/assets/theme-previews/hero-ceramic.jpg',
  ceramicVase: '/assets/theme-previews/ceramic-vase.jpg',
  brassLantern: '/assets/theme-previews/brass-lantern.jpg',
  silverJewelry: '/assets/theme-previews/silver-jewelry.jpg',
  wovenTextile: '/assets/theme-previews/woven-textile.jpg',
  leatherSatchel: '/assets/theme-previews/leather-satchel.jpg',
} as const;

export interface PreviewShowcaseProduct {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  badge?: string;
}

export interface ThemePreviewShowcaseData {
  eyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
  storyTitle: string;
  storyBody: string;
  categories: string[];
  items: PreviewShowcaseProduct[];
}

const CRAFT_SHOWCASES: Record<string, ThemePreviewShowcaseData> = {
  'فخار وخزف': {
    eyebrow: 'خزف يدوي من قلب الأتيليه',
    heroTitle: 'قطع خزفية تُشكَّل بروح الأرض ودفء اليد',
    heroSubtitle: 'إصدارات محدودة من الفخار المزجج والأواني المعمارية المصنوعة على الدولاب بحرفية عالية.',
    heroImage: THEME_PREVIEW_ASSETS.heroCeramic,
    storyTitle: 'حكاية الطين والنار',
    storyBody: 'كل قطعة تمر بمراحل التشكيل اليدوي والتجفيف الطبيعي والحرق المزدوج لتعيش معك سنوات طويلة.',
    categories: ['الكل', 'مزهريات', 'أواني تقديم', 'ديكور طاولات', 'إصدار محدود'],
    items: [
      {
        id: 'prev-cer-1',
        title: 'مزهرية الترافرتين المصقولة',
        subtitle: 'خزف طبيعي بلون رملي مطفي مناسب للزوايا الهادئة',
        category: 'مزهريات',
        price: 780,
        compareAtPrice: 920,
        image: THEME_PREVIEW_ASSETS.ceramicVase,
        badge: 'الأكثر طلباً',
      },
      {
        id: 'prev-cer-2',
        title: 'طقم أتيليه الفخار التراثي',
        subtitle: 'مجموعة أواني يدوية متناسقة للاستخدام اليومي والضيافة',
        category: 'أواني تقديم',
        price: 1250,
        image: THEME_PREVIEW_ASSETS.heroCeramic,
        badge: 'إصدار محدود',
      },
      {
        id: 'prev-cer-3',
        title: 'فانوس نحاس وخزف للمائدة',
        subtitle: 'توليفة دافئة تجمع النحاس المطروق مع قاعدة خزفية',
        category: 'ديكور طاولات',
        price: 940,
        image: THEME_PREVIEW_ASSETS.brassLantern,
      },
      {
        id: 'prev-cer-4',
        title: 'مفرش كتان منسوج للضيافة',
        subtitle: 'نسيج يدوي مكمل لطاولات الخزف والفخار',
        category: 'ديكور طاولات',
        price: 540,
        image: THEME_PREVIEW_ASSETS.wovenTextile,
      },
    ],
  },
  'نحاسيات وإضاءة': {
    eyebrow: 'نحاس مطروق وإضاءة شرقية',
    heroTitle: 'ضوء ينساب عبر نقوش النحاس الأصيل',
    heroSubtitle: 'مصابيح وفوانيس وتحف نحاسية مخرّمة يدوياً بتفاصيل تعكس عراقة الورش الشرقية.',
    heroImage: THEME_PREVIEW_ASSETS.brassLantern,
    storyTitle: 'فن الطرق والتخريم اليدوي',
    storyBody: 'نعمل على صفائح النحاس الخالص بأساليب النقش التقليدي لإنتاج إضاءة دافئة لا تتكرر.',
    categories: ['الكل', 'فوانيس نحاس', 'وحدات إضاءة', 'صواني تراثية', 'تحف'],
    items: [
      {
        id: 'prev-brs-1',
        title: 'فانوس النحاس المخرّم الملكي',
        subtitle: 'نقش يدوي متقن يوزع ظلالاً هندسية دافئة في المكان',
        category: 'فوانيس نحاس',
        price: 1450,
        compareAtPrice: 1700,
        image: THEME_PREVIEW_ASSETS.brassLantern,
        badge: 'قطعة مميزة',
      },
      {
        id: 'prev-brs-2',
        title: 'خاتم فضة ونحاس مطروق',
        subtitle: 'صياغة يدوية دقيقة تجمع لمعان الفضة ودفء النحاس',
        category: 'تحف',
        price: 690,
        image: THEME_PREVIEW_ASSETS.silverJewelry,
      },
      {
        id: 'prev-brs-3',
        title: 'مزهرية فخار بلمسة نحاسية',
        subtitle: 'قطعة ديكور متوازنة للمجالس والمكاتب العصرية',
        category: 'تحف',
        price: 850,
        image: THEME_PREVIEW_ASSETS.ceramicVase,
      },
      {
        id: 'prev-brs-4',
        title: 'مجموعة ضيافة الأتيليه',
        subtitle: 'تشكيلة مختارة بعناية لهدايا البيوت الجديدة',
        category: 'صواني تراثية',
        price: 1180,
        image: THEME_PREVIEW_ASSETS.heroCeramic,
      },
    ],
  },
  'مجوهرات وحُلي': {
    eyebrow: 'صياغة يدوية رفيعة',
    heroTitle: 'حُلي ومجوهرات تُصاغ بلمسة فنية متفردة',
    heroSubtitle: 'فضة إسترليني وأحجار طبيعية مختارة بعناية في تصميمات تجمع البساطة والفخامة.',
    heroImage: THEME_PREVIEW_ASSETS.silverJewelry,
    storyTitle: 'دقة التفاصيل في كل قيراط',
    storyBody: 'تصميمات محدودة تُصاغ وتُصقل يدوياً في الورشة مع شهادة أصالة وتغليف هدايا فاخر.',
    categories: ['الكل', 'خواتم فضة', 'قلائد', 'أساور', 'أطقم هدايا'],
    items: [
      {
        id: 'prev-jew-1',
        title: 'خاتم الفضة المنحوت بالحجر الطبيعي',
        subtitle: 'فضة عيار 925 مصقولة يدوياً بتصميم معماري هادئ',
        category: 'خواتم فضة',
        price: 1150,
        compareAtPrice: 1350,
        image: THEME_PREVIEW_ASSETS.silverJewelry,
        badge: 'الأكثر مبيعاً',
      },
      {
        id: 'prev-jew-2',
        title: 'حافظة مجوهرات جلد طبيعي',
        subtitle: 'جلد مشدود ومخيط يدوياً لحفظ القطع الثمينة بأمان',
        category: 'أطقم هدايا',
        price: 890,
        image: THEME_PREVIEW_ASSETS.leatherSatchel,
      },
      {
        id: 'prev-jew-3',
        title: 'فانوس إضاءة خافتة للزينة',
        subtitle: 'لمسة نحاسية ذهبية تبرز بريق الإكسسوارات والقطع الفنية',
        category: 'أطقم هدايا',
        price: 1290,
        image: THEME_PREVIEW_ASSETS.brassLantern,
      },
      {
        id: 'prev-jew-4',
        title: 'وعاء خزفي لحفظ الخواتم',
        subtitle: 'قطعة فنية صغيرة من الخزف اليدوي لطاولة التزيين',
        category: 'أطقم هدايا',
        price: 420,
        image: THEME_PREVIEW_ASSETS.ceramicVase,
      },
    ],
  },
  'منسوجات ونول': {
    eyebrow: 'نول يدوي وخامات طبيعية',
    heroTitle: 'منسوجات ومكرميات تنسج دفء الحرفة',
    heroSubtitle: 'خيوط قطنية وكتان طبيعي مصبوغ بدرجات الأرض، منسوجة خيطاً بخيط على النول اليدوي.',
    heroImage: THEME_PREVIEW_ASSETS.wovenTextile,
    storyTitle: 'إيقاع النول وصدق الخامة',
    storyBody: 'نستخدم خامات طبيعية 100% ومقاسات قابلة للتخصيص لتناسب كل غرفة في بيتك.',
    categories: ['الكل', 'معلقات جدارية', 'مفارش نول', 'وسائد', 'سجاد يدوي'],
    items: [
      {
        id: 'prev-tex-1',
        title: 'نسيج جداري بالقطن الطبيعي',
        subtitle: 'تدرجات رملية وترابية منسوجة يدوياً على النول الخشبي',
        category: 'معلقات جدارية',
        price: 960,
        compareAtPrice: 1120,
        image: THEME_PREVIEW_ASSETS.wovenTextile,
        badge: 'جديد الموسم',
      },
      {
        id: 'prev-tex-2',
        title: 'مزهرية خزف مكملة للمنسوجات',
        subtitle: 'تناغم لوني مثالي مع المكرمية والنسيج اليدوي',
        category: 'مفارش نول',
        price: 680,
        image: THEME_PREVIEW_ASSETS.ceramicVase,
      },
      {
        id: 'prev-tex-3',
        title: 'حقيبة جلد وكتان يدوية',
        subtitle: 'تجمع متانة الجلد الطبيعي وخفة النسيج القطني',
        category: 'سجاد يدوي',
        price: 1380,
        image: THEME_PREVIEW_ASSETS.leatherSatchel,
      },
      {
        id: 'prev-tex-4',
        title: 'طقم ركن القهوة الفخاري',
        subtitle: 'أكواب وأواني خزفية تكمل دفء الغرفة',
        category: 'وسائد',
        price: 890,
        image: THEME_PREVIEW_ASSETS.heroCeramic,
      },
    ],
  },
  'مصنوعات جلدية': {
    eyebrow: 'جلد طبيعي مخيط يدوياً',
    heroTitle: 'حقائب وجلديات تزداد جمالاً مع الزمن',
    heroSubtitle: 'جلد بقري طبيعي مدبوغ نباتياً ومخيط بغرزة السرج اليدوية لمتانة تدوم لسنوات.',
    heroImage: THEME_PREVIEW_ASSETS.leatherSatchel,
    storyTitle: 'غرزة يدوية لا تفكّها السنين',
    storyBody: 'نختار أجود قطع الجلد الطبيعي ونقصّها ونخيطها يدوياً مع إمكانية حفر الاسم الخاص بك.',
    categories: ['الكل', 'حقائب يومية', 'محافظ', 'أحزمة', 'هدايا رجالية'],
    items: [
      {
        id: 'prev-lth-1',
        title: 'حقيبة كتف جلد طبيعي كونيالك',
        subtitle: 'جلد مدبوغ نباتياً بخياطة يدوية وإكسسوار نحاسي معتّق',
        category: 'حقائب يومية',
        price: 1850,
        compareAtPrice: 2150,
        image: THEME_PREVIEW_ASSETS.leatherSatchel,
        badge: 'الأكثر مبيعاً',
      },
      {
        id: 'prev-lth-2',
        title: 'إكسسوار فضة للجلديات',
        subtitle: 'قطعة فضية مصاغة يدوياً بتصميم عصري متوازن',
        category: 'هدايا رجالية',
        price: 920,
        image: THEME_PREVIEW_ASSETS.silverJewelry,
      },
      {
        id: 'prev-lth-3',
        title: 'فانوس مكتبي من النحاس المعتّق',
        subtitle: 'يكمل أناقة المكاتب الكلاسيكية بروح جلدية دافئة',
        category: 'هدايا رجالية',
        price: 1320,
        image: THEME_PREVIEW_ASSETS.brassLantern,
      },
      {
        id: 'prev-lth-4',
        title: 'منسوج قطني لتغليف الهدايا',
        subtitle: 'نسيج فاخر يضفي طابعاً حرفياً على مقتنياتك',
        category: 'محافظ',
        price: 490,
        image: THEME_PREVIEW_ASSETS.wovenTextile,
      },
    ],
  },
};

const DEFAULT_SHOWCASE: ThemePreviewShowcaseData = {
  eyebrow: 'إصدار حرفي مختار بعناية',
  heroTitle: 'إبداعات يدوية أصيلة بتفاصيل تحكي حكايتها',
  heroSubtitle: 'تشكيلة مختارة من القطع المصنوعة يدوياً بخامات طبيعية وجودة تنفيذ استثنائية.',
  heroImage: THEME_PREVIEW_ASSETS.heroCeramic,
  storyTitle: 'شغف الإتقان في كل قطعة',
  storyBody: 'نؤمن أن كل منتج يدوي يحمل بصمة صانعه، لذلك نهتم بأدق التفاصيل من اختيار الخامة حتى التغليف.',
  categories: ['الكل', 'قطع مميزة', 'ديكور وهدايا', 'إصدارات محدودة', 'الأكثر طلباً'],
  items: [
    {
      id: 'prev-def-1',
      title: 'مزهرية خزف يدوي نحتي',
      subtitle: 'خزف طبيعي مصقول يدوياً بدرجات دافئة متناسقة',
      category: 'ديكور وهدايا',
      price: 780,
      compareAtPrice: 920,
      image: THEME_PREVIEW_ASSETS.ceramicVase,
      badge: 'الأكثر طلباً',
    },
    {
      id: 'prev-def-2',
      title: 'حقيبة جلد طبيعي فاخرة',
      subtitle: 'جلد طبيعي مخيط يدوياً بجودة تنفيذ عالية',
      category: 'قطع مميزة',
      price: 1650,
      image: THEME_PREVIEW_ASSETS.leatherSatchel,
      badge: 'إصدار محدود',
    },
    {
      id: 'prev-def-3',
      title: 'فانوس نحاس مطروق يدوياً',
      subtitle: 'نقوش هندسية دقيقة تعكس إضاءة دافئة ساحرة',
      category: 'ديكور وهدايا',
      price: 1290,
      image: THEME_PREVIEW_ASSETS.brassLantern,
    },
    {
      id: 'prev-def-4',
      title: 'نسيج يدوي بخيوط طبيعية',
      subtitle: 'تصميم متوازن منسوج يدوياً يضيف دفئاً للمكان',
      category: 'إصدارات محدودة',
      price: 840,
      image: THEME_PREVIEW_ASSETS.wovenTextile,
    },
    {
      id: 'prev-def-5',
      title: 'خاتم فضة إسترليني منقوش',
      subtitle: 'صياغة يدوية دقيقة بحجر طبيعي مختار',
      category: 'قطع مميزة',
      price: 1120,
      image: THEME_PREVIEW_ASSETS.silverJewelry,
    },
    {
      id: 'prev-def-6',
      title: 'مجموعة أواني الأتيليه التراثية',
      subtitle: 'تشكيلة خزفية متكاملة للاستخدام اليومي والضيافة',
      category: 'الأكثر طلباً',
      price: 1390,
      image: THEME_PREVIEW_ASSETS.heroCeramic,
    },
  ],
};

export function getThemePreviewShowcase(theme: StorefrontThemeSpec): ThemePreviewShowcaseData {
  const cat = theme.craftCategory || '';
  if (CRAFT_SHOWCASES[cat]) {
    return CRAFT_SHOWCASES[cat];
  }
  if (cat.includes('فخار') || cat.includes('خزف')) return CRAFT_SHOWCASES['فخار وخزف'];
  if (cat.includes('نحاس') || cat.includes('إضاءة') || cat.includes('زجاج')) return CRAFT_SHOWCASES['نحاسيات وإضاءة'];
  if (cat.includes('مجوهرات') || cat.includes('مقتنيات')) return CRAFT_SHOWCASES['مجوهرات وحُلي'];
  if (cat.includes('منسوج') || cat.includes('أزياء') || cat.includes('نول')) return CRAFT_SHOWCASES['منسوجات ونول'];
  if (cat.includes('جلد') || cat.includes('خشب')) return CRAFT_SHOWCASES['مصنوعات جلدية'];

  // Vary hero photo nicely by theme architecture so cards stay visually distinct
  const archHeroMap: Record<string, string> = {
    'dark-atelier': THEME_PREVIEW_ASSETS.silverJewelry,
    'heritage-souq': THEME_PREVIEW_ASSETS.brassLantern,
    'museum-strip': THEME_PREVIEW_ASSETS.leatherSatchel,
    'lookbook-magazine': THEME_PREVIEW_ASSETS.wovenTextile,
    'gallery-masonry': THEME_PREVIEW_ASSETS.ceramicVase,
    'bento-showcase': THEME_PREVIEW_ASSETS.heroCeramic,
  };
  const heroOverride = theme.architecture ? archHeroMap[theme.architecture] : undefined;
  return heroOverride ? { ...DEFAULT_SHOWCASE, heroImage: heroOverride } : DEFAULT_SHOWCASE;
}
