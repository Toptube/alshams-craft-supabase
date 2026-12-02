import type { WorldLandingThemeId } from '../lib/landingThemes';
import type { LandingCustomColors } from '../lib/colorPalettesLibrary';
import type { WelcomeOfferPopupConfig } from '../components/common/WelcomeOfferPopupModal';

export interface BrandAssetPair {
  light: string;
  dark: string;
}

export interface LandingNavLink {
  id: string;
  label: string;
  href: string;
}

export interface LandingFeatureCardItem {
  id: string;
  title: string;
  description: string;
}

export interface LandingStepItem {
  id: string;
  stepNumber: string;
  title: string;
  description: string;
}

export interface LandingReviewItem {
  id: string;
  quote: string;
  author: string;
  workshop: string;
  rating: number;
}

export interface LandingUpdateItem {
  id: string;
  tag: string;
  version: string;
  title: string;
  description: string;
}

export interface LandingFaqItem {
  id: string;
  q: string;
  a: string;
}

export interface LandingHeroMetricItem {
  id: string;
  value: string;
  label: string;
  detail: string;
}

export type LandingLayoutPreset =
  | WorldLandingThemeId
  | 'editorial_craft'
  | 'executive_obsidian'
  | 'gallery_minimal'
  | 'conversion_split'
  | 'custom_injected';

export type LandingAccentTheme =
  | 'solar_orange'
  | 'emerald_craft'
  | 'royal_indigo'
  | 'crimson_clay';

export interface InjectedLandingTemplateSnapshot {
  id: string;
  name: string;
  html: string;
  css: string;
  savedAt: string;
}

export interface LandingTypographyConfig {
  arHeadingFont: string;
  arBodyFont: string;
  enHeadingFont: string;
  enBodyFont: string;
  headingScale: number;
  bodyScale: number;
  headingWeight: number;
  bodyWeight: number;
}

export interface LandingHeroBackdropConfig {
  placement: 'behind' | 'split' | 'foreground' | 'hidden';
  imageUrl?: string;
  opacity: number;
  scrimOpacity: number;
  blurAmount: number;
}

export interface LandingHeroVideoConfig {
  enabled: boolean;
  url: string;
  title?: string;
}

export interface LandingDesignConfig {
  activePreset: LandingLayoutPreset;
  accentTheme: LandingAccentTheme;
  heroImageUrl: string;
  materialsImageUrl: string;
  supplierImageUrl: string;
  paletteId?: string;
  customColors?: LandingCustomColors | null;
  typography?: Partial<LandingTypographyConfig>;
  heroBackdrop?: Partial<LandingHeroBackdropConfig>;
  heroVideo?: LandingHeroVideoConfig;
  motionMode?: 'static' | 'kinetic' | '3d';
  tilt3D?: boolean;
  shineEffect?: boolean;
  welcomeOffer?: WelcomeOfferPopupConfig;
  injectedTemplate: {
    enabled: boolean;
    name: string;
    html: string;
    css: string;
    autoHydrate: boolean;
    updatedAt?: string;
    history?: InjectedLandingTemplateSnapshot[];
  };
}

export interface AboutEmbeddedVideoItem {
  id: string;
  title: string;
  url: string;
  position: 'above' | 'below';
}

export interface AboutPageSectionCms {
  eyebrow: string;
  headline: string;
  headlineHighlight?: string;
  subheadline: string;
  bodyParagraphs: string[];
  moreTitle: string;
  moreDetails: string[];
  ctaLabel: string;
  imageUrl?: string;
  galleryUrls?: string[];
  bgImageUrl?: string;
  videos?: AboutEmbeddedVideoItem[];
  defaultOpen?: boolean;
}

export type AboutCustomSectionCtaAction =
  | 'join_family'
  | 'join_supplier'
  | 'open_market'
  | 'open_suppliers_market'
  | 'open_calculator'
  | 'custom_url';

export interface AboutCustomSection {
  id: string;
  eyebrow: string;
  headline: string;
  headlineHighlight?: string;
  subheadline: string;
  bodyParagraphs: string[];
  bulletPoints?: string[];
  ctaLabel?: string;
  ctaAction?: AboutCustomSectionCtaAction;
  ctaUrl?: string;
  imageUrl?: string;
  galleryUrls?: string[];
  bgImageUrl?: string;
  videos?: AboutEmbeddedVideoItem[];
  themeStyle?: 'light' | 'warm' | 'dark';
  layoutStyle?: 'split_right' | 'split_left' | 'centered';
  defaultOpen?: boolean;
}

export const DEFAULT_ABOUT_SECTION_ORDER: string[] = [
  'hero',
  'origin',
  'founder',
  'tygos',
  'familyHeart',
  'ecosystem',
  'vision',
  'finalInvitation',
];

export interface AboutPageCmsConfig {
  pageHeaderTitle?: string;
  themePreset?: string;
  sectionOrder?: string[];
  hiddenSectionIds?: string[];
  customSections?: AboutCustomSection[];
  typography?: {
    headingFont: string;
    bodyFont: string;
    headingScale: number;
    bodyScale: number;
  };
  colors: {
    navyHeadline: string;
    bodyInk: string;
    accentOrange: string;
    beigeBg: string;
    bgImageOpacity: number; // 0 to 65
  };
  og: {
    title: string;
    description: string;
    imageUrl: string;
  };
  hero: AboutPageSectionCms & {
    captionQuote: string;
    secondaryCtaLabel: string;
  };
  origin: AboutPageSectionCms & {
    observations: string[];
    turningQuestion: string;
    turningAnswer: string;
  };
  founder: AboutPageSectionCms & {
    founderName: string;
    founderTitle: string;
    lenses: Array<{ lens: string; text: string }>;
    quote: string;
  };
  tygos: AboutPageSectionCms & {
    sectors: string[];
    perspectives: Array<{ title: string; desc: string }>;
    closingLine: string;
  };
  familyHeart: AboutPageSectionCms & {
    roles: Array<{ role: string; line: string }>;
    monumentStatement: string;
    monumentHighlight: string;
  };
  ecosystem: AboutPageSectionCms;
  vision: AboutPageSectionCms & {
    dreams: string[];
  };
  finalInvitation: {
    eyebrow: string;
    headline: string;
    headlineHighlight: string;
    bodyParagraphs: string[];
    moreTitle: string;
    moreDetails: string[];
    primaryCtaLabel: string;
    supplierCtaLabel: string;
    marketCtaLabel: string;
    imageUrl?: string;
    galleryUrls?: string[];
    bgImageUrl?: string;
    videos?: AboutEmbeddedVideoItem[];
  };
}

export function resolveAboutSectionOrder(cfg: AboutPageCmsConfig): string[] {
  const customIds = (Array.isArray(cfg.customSections) ? cfg.customSections : [])
    .map((s) => s?.id)
    .filter((id): id is string => Boolean(id));
  const validSet = new Set<string>([...DEFAULT_ABOUT_SECTION_ORDER, ...customIds]);
  const rawOrder = Array.isArray(cfg.sectionOrder) ? cfg.sectionOrder : [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const id of rawOrder) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  for (const id of DEFAULT_ABOUT_SECTION_ORDER) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  for (const id of customIds) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export const DEFAULT_ABOUT_PAGE_CMS: AboutPageCmsConfig = {
  pageHeaderTitle: 'حكاية الشمساوية',
  themePreset: 'shamsawiyah_royal',
  sectionOrder: [...DEFAULT_ABOUT_SECTION_ORDER],
  hiddenSectionIds: [],
  customSections: [],
  typography: {
    headingFont: 'Cairo',
    bodyFont: 'Cairo',
    headingScale: 1,
    bodyScale: 1,
  },
  colors: {
    navyHeadline: '#0B152B',
    bodyInk: '#111827',
    accentOrange: '#EA580C',
    beigeBg: '#FAF6EE',
    bgImageOpacity: 24,
  },
  og: {
    title: 'حكاية الشمساوية — عيلة كلنا في ضهر بعض',
    description:
      'إحنا مش بنبني منصة... إحنا بنبني عيلة. عيلة كلنا في ضهر بعض. تعرّف على قصة الشمس كرافت وتايجوس ورؤية المهندس حسام بسيوني.',
    imageUrl: '/assets/about/family-group-og.jpg',
  },
  hero: {
    eyebrow: 'حكاية الشمساوية',
    headline: 'مش لازم تكون كبير علشان تبدأ كبير...',
    headlineHighlight: 'المهم تلاقي اللي يقف في ضهرك.',
    subheadline:
      'أهلاً بيك في عيلة الشمساوية... مجتمع اتعمل علشان كل موهبة تلاقي مكان، وكل صاحب حرفة يلاقي فرصة، وكل واحد يلاقي ناس تكون في ضهره.',
    bodyParagraphs: [
      'إحنا مش مجرد منصة للبيع والشراء.',
      'إحنا فكرة بدأت من أرض الواقع، من ناس عاشت تفاصيل الشغل، وعرفت تحدياته، وقررت تعمل حاجة مختلفة.',
      'عيلة كل واحد فيها يقدر يكبر بطريقته، ويستفيد من خبرة غيره، ويلاقي مساحة تساعده يبدأ ويستمر وينجح.',
    ],
    moreTitle: 'ليه بنقول على الشمساوية «عيلة» مش مجرد منصة؟',
    moreDetails: [],
    ctaLabel: 'خليك جزء من الحكاية',
    secondaryCtaLabel: 'كمّل الحكاية',
    captionQuote: '«إحنا مش بنبني منصة... إحنا بنبني عيلة. عيلة كلنا في ضهر بعض.»',
    imageUrl: '/assets/about/hero-family.jpg',
    bgImageUrl: '/assets/about/hero-family.jpg',
    videos: [],
    defaultOpen: true,
  },
  origin: {
    eyebrow: 'البداية · AlSHams craft · منذ 2019',
    headline: 'كل عيلة ليها بداية... وبدايتنا كانت من الشمس كرافت.',
    subheadline:
      'من شغف حقيقي بالحرف اليدوية سنة 2019، عشنا تفاصيل الورش والخامات والتسعير يوم بيوم.',
    bodyParagraphs: [
      'من سنة 2019 بدأت رحلة الشمس كرافت (AlSHams craft) في عالم الهاند ميد والصناعات الإبداعية.',
      'كانت البداية من شغف بالحرف اليدوية، وإيمان إن المنتج المصنوع بإيد فنان يستحق قيمة حقيقية، وإن كل قطعة وراها مجهود وخبرة ووقت وتفاصيل.',
      'ومع الوقت، اتسعت التجربة، واتعرفنا على فنانين وحرفيين وأصحاب ورش وموردين. وعشنا معاهم تفاصيل الشغل الحقيقي: الخامات، والتكلفة، والإنتاج، والتسعير، والتسويق، والبيع، والتحديات اليومية.',
    ],
    observations: [
      'شفنا ناس عندها موهبة كبيرة لكنها محتاجة فرصة.',
      'وشفنا ورش عندها قدرة على الإنتاج لكنها محتاجة أدوات تساعدها تنظم شغلها.',
      'وشفنا موردين عندهم خامات مهمة لكن محتاجين يوصلوا للناس اللي بتدور عليها.',
    ],
    turningQuestion: '«ليه كل واحد بيحاول ينجح لوحده، وإحنا ممكن نساعد بعض وننجح مع بعض؟»',
    turningAnswer: 'ومن هنا بدأت فكرة الشمساوية.',
    moreTitle: 'بدايتنا من الشمس كرافت',
    moreDetails: [],
    ctaLabel: 'ابدأ معانا الحكاية',
    imageUrl: '/assets/about/shams-craft-origin.jpg',
    bgImageUrl: '/assets/about/shams-craft-origin.jpg',
    videos: [],
    defaultOpen: true,
  },
  founder: {
    eyebrow: 'صاحب الرؤية',
    headline: 'من هو حسام بسيوني؟',
    subheadline:
      'الفكرة بدأت من أرض الواقع... ومن فهم تفاصيل الشغل من كل جوانبه.',
    founderName: 'المهندس حسام بسيوني',
    founderTitle: 'مؤسس الشمس كرافت، وتايجوس، وصاحب رؤية منظومة الشمساوية.',
    bodyParagraphs: [
      'وراء فكرة الشمساوية تجربة إنسان عاش تفاصيل العمل من أكتر من زاوية.',
      'من خلال دراسته وخبرته في مجال التصميم الداخلي والديكور، وخبرته في المحاسبة المالية ومحاسبة التكاليف، وتجربته العملية في إدارة الأعمال والحرف اليدوية، اتكونت عنده رؤية مختلفة لطبيعة المشروعات واحتياجات أصحابها.',
    ],
    lenses: [
      { lens: 'بعين المهندس', text: 'اللي بيفكر في التصميم والتفاصيل والجودة.' },
      {
        lens: 'بعين المحاسب',
        text: 'اللي بيهتم بالتكلفة الحقيقية، وحساب المجهود، وفهم الأرقام، والحفاظ على استمرارية المشروع.',
      },
      {
        lens: 'بعين الصنايعي',
        text: 'اللي عارف إن كل منتج وراه تعب وخبرة ووقت ومجهود، وإن اللي بيشتغل بإيده محتاج حد يقدر قيمة شغله.',
      },
      {
        lens: 'بعين صاحب المشروع',
        text: 'اللي بيحاول يوازن بين المصروفات والإنتاج والتسويق والبيع وتحقيق الاستمرارية.',
      },
    ],
    quote:
      '«أنا مؤمن إن كل واحد فينا عنده خبرة يقدر يقدمها، وإننا مهما اختلفت أدوارنا ومجالاتنا، نقدر نساعد بعض ونوصل لحاجة أكبر من اللي نقدر نعمله لوحدنا. والنجاح الحقيقي مش إنك تكون في المقدمة لوحدك، لكن إنك تقدر تمد إيدك لغيرك وتساعده يوصل.»',
    moreTitle: 'رسالة المهندس حسام لكل فنان وصاحب ورشة ومورد',
    moreDetails: [
      'ليه صاحب الحرفة يضطر يتعلم كل حاجة لوحده؟ وليه صاحب الورشة يواجه كل التحديات من غير أدوات تساعده؟',
      'بنينا الشمساوية عشان تكون البيت اللي يجمعنا كلنا، وتحفظ حق اللي بيتعب وتفتح له طريق واضح للنمو والاستمرارية.',
      'الباب مفتوح دايماً لأي اقتراح أو فكرة تطويرية من أفراد العيلة — لأن المنظومة دي اتعملت بيكم وليكم.',
    ],
    ctaLabel: 'إيدك في إيدينا',
    imageUrl: '/assets/about/founder-hossam-portrait.jpg',
    bgImageUrl: '/assets/about/shams-craft-origin.jpg',
    videos: [],
    defaultOpen: true,
  },
  tygos: {
    eyebrow: 'شركتنا التقنية · Tygos',
    headline: 'لأن الأفكار الكبيرة محتاجة تكنولوجيا تفهمها وتكملها.',
    subheadline:
      'حلول رقمية مصممة من قلب الواقع لخدمة الحرف اليدوية والصناعات الإبداعية والضيافة.',
    bodyParagraphs: [
      'مع اتساع الرؤية، أصبح واضحاً إن المجالات اللي بنشتغل فيها محتاجة حلول تقنية حديثة، مش مجرد برامج تقليدية منفصلة. ومن هنا جت فكرة تأسيس شركة تايجوس (Tygos).',
      'شركة تقنية حديثة أنشأناها علشان تكون امتداداً لرؤيتنا، وتساعدنا في تطوير منظومات رقمية متكاملة تفهم طبيعة القطاعات اللي بنخدمها. كان هدفنا إننا ما نبنيش برامج لمجرد إنها تحتوي على خصائص كتير، لكن نبني حلولاً نابعة من فهم حقيقي لطبيعة العمل واحتياجات الناس اللي بتستخدمها.',
    ],
    sectors: [
      'الهاند ميد والصناعات اليدوية والإبداعية.',
      'السياحة والضيافة والمطاعم والفنادق والقرى السياحية والكافيهات.',
    ],
    perspectives: [
      {
        title: 'منظور صاحب المكان',
        desc: 'اللي محتاج يدير شغله ويتابع التشغيل وياخد قرارات صحيحة.',
      },
      {
        title: 'منظور المحاسب',
        desc: 'اللي محتاج أرقام دقيقة وتكاليف حقيقية ورؤية مالية واضحة.',
      },
      {
        title: 'منظور الشخص اللي بيمارس الشغل بنفسه',
        desc: 'اللي عارف التفاصيل اليومية والمشكلات الحقيقية واحتياجات التنفيذ.',
      },
    ],
    closingLine:
      'لأننا مؤمنين إن التكنولوجيا الناجحة مش اللي تعقد الشغل، لكن اللي تفهمه وتسهّله وتخلي كل جزء فيه يكمل التاني.',
    moreTitle: 'تايجوس — التكنولوجيا لخدمة الرؤية',
    moreDetails: [],
    ctaLabel: 'جرّب أدواتنا مجاناً',
    imageUrl: '/assets/about/tygos-craft-tech.jpg',
    bgImageUrl: '/assets/about/tygos-craft-tech.jpg',
    videos: [],
    defaultOpen: true,
  },
  familyHeart: {
    eyebrow: 'القلب الحقيقي لمنظومة الشمساوية',
    headline: 'إحنا عايزين نبني عيلة...',
    headlineHighlight: 'مش مجرد مجتمع إلكتروني.',
    subheadline: 'كلمة العيلة عندنا مش مجرد اسم — كلنا في ضهر بعض.',
    bodyParagraphs: [
      'عايزين نبني مجتمع مفيهوش حد بيحارب لوحده. اللي يعرف حاجة يعلمها، واللي عنده خبرة يشاركها، واللي يقدر يساعد غيره ما يتأخرش عنه.',
      'مش لازم كلنا نكون بنفس الحجم، ولا نشتغل في نفس الحرفة، ولا نحقق نفس النتائج. لكن المهم إننا نكون في ضهر بعض. لأن نجاح فرد من العيلة مش خسارة للباقي، بالعكس... كل ما فرد يكبر، العيلة كلها بتكبر معاه.',
    ],
    roles: [
      { role: 'الفنان', line: 'يلاقي ناس فاهمة تعبه ومقدّرة قيمة إبداعه.' },
      { role: 'صاحب الورشة', line: 'يلاقي اللي يساعده ينظّم ويطوّر إنتاجه.' },
      { role: 'المورد', line: 'يلاقي مجتمع حقيقي محتاج خاماته وأدواته.' },
      { role: 'الخبير', line: 'يلاقي مساحة ينقل فيها خبرته ويترك أثر.' },
      { role: 'المبتدئ', line: 'يلاقي ناس تشجعه وتساعده ياخد أول خطوة.' },
    ],
    monumentStatement: '«إيد واحدة ممكن تعمل منتج...',
    monumentHighlight: 'لكن إيدينا مع بعض ممكن تبني مستقبل.»',
    moreTitle: 'عيلة الشمساوية',
    moreDetails: [],
    ctaLabel: 'مكانك وسطنا محفوظ',
    imageUrl: '/assets/about/family-group-og.jpg',
    bgImageUrl: '/assets/about/family-group-og.jpg',
    videos: [],
    defaultOpen: true,
  },
  ecosystem: {
    eyebrow: 'عيلتنا بتكبر بإيه؟',
    headline: 'كل واحد في العيلة ليه مكان... وكل جزء بيكمل التاني.',
    subheadline:
      'كل أداة ووحدة في منظومة الشمساوية اتعملت علشان تخدم فرد حقيقي من أفراد العيلة وتسهّل خطواته اليومية.',
    bodyParagraphs: [],
    moreTitle: 'وحدات المنظومة',
    moreDetails: [],
    ctaLabel: 'يشرفنا تكون جزء من المنظومة',
    bgImageUrl: '/assets/about/hero-family.jpg',
    videos: [],
    defaultOpen: true,
  },
  vision: {
    eyebrow: 'رؤيتنا للمستقبل',
    headline: 'بدأنا من مصر... وحلمنا أكبر من الحدود.',
    subheadline:
      'مساحة حقيقية تساعد أصحاب الحرف والصناعات الإبداعية يبدأوا ويتعلموا وينتجوا ويكبروا معاً.',
    bodyParagraphs: [
      'طموحنا إن عيلة الشمساوية تكبر، وتجمع أصحاب الحرف والصناعات الإبداعية من كل مكان. نبدأ من مصر، ونفتح أبوابنا للعالم العربي، ونسعى للوصول لمجتمعات أوسع.',
      'مش هدفنا إننا نكون أكبر منصة في عدد المنتجات فقط. هدفنا إننا نكون مساحة حقيقية تساعد الناس تبدأ، وتتعلم، وتنتج، وتبيع، وتكبر.',
    ],
    dreams: [
      'عايزين نشوف ورش صغيرة تتحول لمشروعات ناجحة.',
      'وفنانين يقدروا يعيشوا من موهبتهم.',
      'وموردين يلاقوا أسواق جديدة.',
      'وشباب يلاقوا فرصة حقيقية في المجال اللي بيحبوه.',
      'والأهم إننا نشوف مجتمع بيكبر، وكل فرد فيه بيساعد التاني.',
    ],
    moreTitle: 'رؤيتنا للمستقبل',
    moreDetails: [],
    ctaLabel: 'نكبر سوا خطوة بخطوة',
    imageUrl: '/assets/about/future-vision.jpg',
    bgImageUrl: '/assets/about/future-vision.jpg',
    videos: [],
    defaultOpen: true,
  },
  finalInvitation: {
    eyebrow: 'دعوة من القلب',
    headline: 'باب عيلتنا مفتوح ليك...',
    headlineHighlight: 'أياً كان دورك.',
    bodyParagraphs: [
      'سواء كنت فنان لسه بتبدأ خطوتك الأولى، أو صاحب ورشة بتدور على تنظيم ونمو، أو مورد خامات عايز توصل لعملاء حقيقيين، أو خبير حابب تشارك خبرتك وتسيب أثر... ليك مكان وسط عيلة الشمساوية.',
    ],
    moreTitle: 'انضم للعيلة',
    moreDetails: [],
    primaryCtaLabel: 'خليك جزء من العيلة (فنان / ورشة)',
    supplierCtaLabel: 'انضم كمورد خامات',
    marketCtaLabel: 'تصفح سوق الشمساوية',
    videos: [],
  },
};

export interface LandingCmsConfig {
  cmsRevision?: number;
  designConfig?: LandingDesignConfig;
  aboutPageConfig?: AboutPageCmsConfig;
  brandAssets: {
    platformLogo: BrandAssetPair;
    brandIcon: BrandAssetPair;
    falconMascot: BrandAssetPair;
    shamousaMascot: BrandAssetPair;
  };
  header: {
    ctaButtonText: string;
    welcomeGateButtonText: string;
    navLinks: LandingNavLink[];
  };
  hero: {
    falconBadgeText: string;
    headlineLine1: string;
    headlineHighlight: string;
    description: string;
    primaryCtaText: string;
    secondaryCtaText: string;
    trustBadge1: string;
    trustBadge2: string;
    trustBadge3: string;
    metrics?: LandingHeroMetricItem[];
  };
  sections: {
    unifiedEngine?: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      ctaText: string;
      cards: LandingFeatureCardItem[];
      pipelineSteps: string[];
    };
    safeAccounts: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      ctaText: string;
      cards: LandingFeatureCardItem[];
    };
    aiPartners: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      falconName: string;
      falconRoleBadge: string;
      falconDescription: string;
      falconFootnote: string;
      shamousaName: string;
      shamousaRoleBadge: string;
      shamousaDescription: string;
      shamousaFootnote: string;
      simulatorTitle: string;
      simulatorCtaText: string;
    };
    craftLifecycle: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      ctaText: string;
      steps: LandingStepItem[];
    };
    crmClients: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      bullets: string[];
      ctaText: string;
    };
    smartCatalog: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      bullets: string[];
      ctaText: string;
    };
    craftStore: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      bullets: string[];
      ctaText: string;
    };
    toolMaintenance: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      bullets: string[];
      ctaText: string;
    };
    suppliersPromo: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      bullets: string[];
      ctaText: string;
    };
    familyProfile?: {
      visible: boolean;
      badge: string;
      titleLine1: string;
      titleHighlight: string;
      description: string;
      communityTitle: string;
      communityDesc: string;
      profileTitle: string;
      profileDesc: string;
      ctaText: string;
    };
    reviews: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      feedbackCtaText: string;
      items: LandingReviewItem[];
    };
    whatsNew: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      items: LandingUpdateItem[];
    };
    faq: {
      visible: boolean;
      badge: string;
      title: string;
      subtitle: string;
      items: LandingFaqItem[];
    };
    finalCta: {
      visible: boolean;
      title: string;
      subtitle: string;
      ctaText: string;
    };
    footer: {
      brandTitle: string;
      brandSubtitle: string;
      copyrightText: string;
      subTagline: string;
    };
  };
  welcomeGate: {
    headlineLine1: string;
    headlineHighlight: string;
    description: string;
    ctaText: string;
    anthemHintText: string;
  };
  updatedAt?: string;
}

export const DEFAULT_LANDING_MEDIA = {
  heroImageUrl: '/images/landing/landing_hero_artisan_studio_1795374648503.jpg',
  materialsImageUrl: '/images/landing/landing_craft_gallery_1795374648333.jpg',
  supplierImageUrl: '/images/landing/landing_suppliers_warehouse_1795374647537.jpg',
};

export function normalizeLandingMediaUrl(rawUrl: string | undefined, fallbackUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallbackUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('179509526')) return fallbackUrl;
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed.replace('/src/assets/images/', '/images/landing/');
  }
  return trimmed;
}

export const DEFAULT_BRAND_ASSETS = {
  platformLogo: {
    light: '',
    dark: '',
  },
  brandIcon: {
    light: '/brand_icon_light.png',
    dark: '/brand_icon_dark.png',
  },
  falconMascot: {
    light: '/falcon_mascot_transparent.png',
    dark: '/falcon_mascot_transparent.png',
  },
  shamousaMascot: {
    light: '/shamousa_mascot_transparent.png',
    dark: '/shamousa_mascot_transparent.png',
  },
};

export const DEFAULT_DESIGN_CONFIG: LandingDesignConfig = {
  activePreset: 'ivory_editorial',
  accentTheme: 'solar_orange',
  heroImageUrl: DEFAULT_LANDING_MEDIA.heroImageUrl,
  materialsImageUrl: DEFAULT_LANDING_MEDIA.materialsImageUrl,
  supplierImageUrl: DEFAULT_LANDING_MEDIA.supplierImageUrl,
  injectedTemplate: {
    enabled: false,
    name: 'تصميم مخصص محقون',
    html: '',
    css: '',
    autoHydrate: true,
    history: [],
  },
};

export const DEFAULT_LANDING_CMS_CONFIG: LandingCmsConfig = {
  cmsRevision: 7,
  designConfig: { ...DEFAULT_DESIGN_CONFIG, injectedTemplate: { ...DEFAULT_DESIGN_CONFIG.injectedTemplate } },
  brandAssets: {
    platformLogo: { ...DEFAULT_BRAND_ASSETS.platformLogo },
    brandIcon: { ...DEFAULT_BRAND_ASSETS.brandIcon },
    falconMascot: { ...DEFAULT_BRAND_ASSETS.falconMascot },
    shamousaMascot: { ...DEFAULT_BRAND_ASSETS.shamousaMascot },
  },
  header: {
    ctaButtonText: 'ابدأ مجاناً',
    welcomeGateButtonText: 'بوابة الترحيب',
    navLinks: [
      { id: 'unified-engine', label: 'الخامات والورش', href: '#unified-engine' },
      { id: 'safe-accounts', label: 'المالية وهلخصهالك', href: '#safe-accounts' },
      { id: 'ai-partners', label: 'صقر وشموسة', href: '#ai-partners' },
      { id: 'trainers-academy', label: 'أكاديمية الخبراء', href: '#trainers-academy' },
      { id: 'suppliers-promo', label: 'بوابة الموردين', href: '#suppliers-promo' },
    ],
  },
  hero: {
    falconBadgeText: 'صقر وشموسة + أكاديمية الخبراء والمدربين',
    headlineLine1: 'عشان إيدك بتتلف في حرير..',
    headlineHighlight: 'ورشتك تستاهل منظومة تحسبها بالضمير',
    description:
      'منظومة التشغيل والمحاسبة الأولى للحرف اليدوية وموردي الخامات في مصر والعالم العربي: 395+ خامة موحدة بكود رباعي، 50+ ورشة بمعادلات مصححة، بطاقة «هلخصهالك»، أكاديمية الخبراء والمدربين بشروحات مدمجة داخل المنصة، وجناح أدوات النمو الذكية للورش والموردين.',
    primaryCtaText: 'افتح ورشتك مجاناً',
    secondaryCtaText: 'سجل كمورد خامات B2B',
    trustBadge1: '395+ خامة موحدة و50+ ورشة مصححة',
    trustBadge2: 'أكاديمية الخبراء + شروحات مدمجة بالمنصة',
    trustBadge3: 'أدوات النمو الذكية للورش والموردين',
    metrics: [
      { id: 'm1', value: '+395', label: 'خامة موحدة ومصنّفة', detail: '12 قسماً بكود رباعي TH0001.01#B003 ومسميات سوقية' },
      { id: 'm2', value: '+50', label: 'ورشة في 14 قسماً', detail: 'معادلات هندسية مصححة ث1–ث6 + دمج أي حِرفتين' },
      { id: 'm3', value: '9 أدوات', label: 'جناح النمو للورش والموردين', detail: 'تقويم الإنتاج، هدايا الشركات، جواز QR، شراء تعاوني ورادار طلب' },
      { id: 'm4', value: '100% داخلي', label: 'أكاديمية الخبراء والشروحات', detail: 'فيديوهات يوتيوب وفيسبوك وتيك توك داخل المنصة بملء الشاشة مع إشعار فوري' },
    ],
  },
  sections: {
    unifiedEngine: {
      visible: true,
      badge: '01 · البنية الهندسية المعتمدة — الخامات الموحدة والورش الـ 14',
      title: 'منظومة خامات رباعية الأكواد.. و50+ ورشة بمعادلات مصححة بالمليم',
      subtitle:
        'لا مزيد من التخمين أو خلط مسميات السوق أو تكرار الهالك. كل خامة لها هوية هندسية موحدة، وكل حرفة لها معادلتها الدقيقة القابلة للمعايرة لورشتك.',
      ctaText: 'جرّب حاسبة الـ 14 قسماً الآن',
      cards: [
        {
          id: 'ue1',
          title: 'كود الخامة الرباعي وفك الالتباس الذكي',
          description:
            'بنية دقيقة من 4 مستويات (القسم ← الخامة الرئيسية ← المقاس/المواصفة ← الماركة مثل TH0001.01#B003) مع قاموس مسميات دارجة AL00001+ يفصل تلقائياً بين خيط الخرز وخرز الزينة دون خلط.',
        },
        {
          id: 'ue2',
          title: '6 قواعد محاسبية مصححة (ث1–ث6)',
          description:
            'هالك موحّد على الصافي فقط بدون ازدواجية مع كفاءة القص، أجر عمل للتحضير والتنفيذ والتشطيب بدون أجر وقت التجفيف، طاقة الأفران، إطفاء القوالب، وتوزيع التكلفة على القطع السليمة فقط.',
        },
        {
          id: 'ue3',
          title: 'التمييز الدقيق بين الهامش Margin والزيادة Markup',
          description:
            'احسب سعر البيع العادل مع عمولات المنصات وبوابات الدفع وضريبة القيمة المضافة والخصومات، مع توضيح فوري للفارق الرياضي بين زيادة 50% على التكلفة وهامش 33.3% من سعر البيع.',
        },
        {
          id: 'ue4',
          title: '14 قسماً حرفياً + دمج الحِرف الشامل',
          description:
            'من المكرمية والكروشيه والبانش نيدل والتافتنج، للريزن والصابون البارد (بمعادلة التصبن SAP وتحذيرات NaOH) والشموع، للخشب والليزر CNC والطباعة 3D والجلود والزجاج المعشق ودمج أي حِرفتين معاً.',
        },
      ],
      pipelineSteps: [
        'استيراد الخامات الموحدة',
        'حاسبة التكاليف أو صقر AI',
        'الأرشيف (كارت الصنف)',
        'الكتالوج المرجعي',
        'متجر الفنان المستقل',
        'سوق الشمساوية بموافقة الفنان والإدارة',
      ],
    },
    safeAccounts: {
      visible: true,
      badge: '02 · الإدارة المالية وبطاقة «هلخصهالك»',
      title: 'عقلك المالي بالبلدي الشيك.. بدون دائن ومدين ولا دفتر ضايع',
      subtitle:
        'بطاقة «هلخصهالك» للورش وللموردين تقعد معاك 30 ثانية وتقولك الخلاصة: معانا كام وفين، لينا كام بره عند مين ومتأخر كام يوم، علينا كام للموردين والمصانع، وإيه اللي شغال ونايم في المخزن.',
      ctaText: 'افتح حسابك واضبط خزينتك اليوم',
      cards: [
        {
          id: 'sc1',
          title: 'معانا كام وفين لحظياً',
          description:
            'فصل كامل بين الكاش في درج الورشة أو الفروع، تحويلات إنستاباي والبنك، والمحافظ والعُهد النقدية مع مطابقة يومية فورية.',
        },
        {
          id: 'sc2',
          title: 'لينا كام بره + تذكير لطيف بالواتساب',
          description:
            'كشف فوري بالعملاء المتأخرين وعدد أيام التأخير مع تحذير من البيع الآجل المتكرر وزر يصيغ رسالة تذكير مهذبة على واتساب بضغطة واحدة.',
        },
        {
          id: 'sc3',
          title: 'علينا كام للموردين والمصانع',
          description:
            'متابعة فواتير الشراء الآجلة وتوريدات الخامات ومواعيد الاستحقاق وعُهد الصناع عشان سيولة الورشة أو الفروع ما تنكشفش أبداً.',
        },
        {
          id: 'sc4',
          title: 'رادار حركة المخزون (طاير vs نايم)',
          description:
            'اعرف فوراً أكثر الخامات سحباً لتأمينها قبل النفاد، وأبطأ الأصناف حركة لتصريفها بعروض ذكية وتحرير رأس المال الراكد.',
        },
      ],
    },
    aiPartners: {
      visible: true,
      badge: '03 · صقر الشمساوية وشموسة — شركاء التشغيل والهندسة',
      title: 'شموسة وصقر معاك على الخط.. فاهمين الصنعة وأرقام ورشتك الحية',
      subtitle:
        'مش مجرد دردشة عامة — دول مساعدين مربوطين بأرصدة خزينتك، مخزنك، خاماتك الـ 395، ومعادلات الورش الـ 14، مع بحث سوق حي وتفريغ صوتي عربي.',
      falconName: 'صقر الشمساوية',
      falconRoleBadge: 'المستشار الهندسي والتسعيري',
      falconDescription:
        'يحلل مواصفات وأبعاد المشغولة عبر الـ 50+ ورشة، يحسب الخامات الصافية والهالك وساعات العمل والهامش، ويديك زر «تصدير للحاسبة» بضغطة واحدة.',
      falconFootnote: 'متصل بالمعادلات المصححة ث1–ث6 والبحث السوقي الحي',
      shamousaName: 'شموسة',
      shamousaRoleBadge: 'مديرة العمليات والخزائن',
      shamousaDescription:
        'دليلك الفوري داخل المنظومة: تراجع معاك «هلخصهالك»، تنبهك لنواقص الخامات وأوامر التشغيل المفتوحة، وتدلك على أي شاشة أو معادلة في ثانية.',
      shamousaFootnote: 'متصلة مباشرة بأدوات استعلام الخزائن والمخازن والفروع',
      simulatorTitle: 'جرّب ردود صقر وشموسة الحية',
      simulatorCtaText: 'ابدأ المحادثة مع صقر وشموسة في ورشتك',
    },
    craftLifecycle: {
      visible: true,
      badge: '04 · دورة حياة المشغولة والبيع المنضبط',
      title: 'من استيراد الخامة لحد متجرك المستقل وسوق الشمساوية',
      subtitle:
        'مسار إنتاجي محكم يبدأ من كارت الصنف في الأرشيف، ويحفظ قرار الفنان الكامل في اختيار ما يُنشر لمتجره وما يُرفع لسوق الشمساوية.',
      ctaText: 'ابدأ بناء كتالوجك ومتجرك مجاناً',
      steps: [
        {
          id: 'st1',
          stepNumber: '01',
          title: 'الخامات والحاسبة الدقيقة',
          description:
            'استورد خاماتك من المنظومة الموحدة وسعّر القطعة بمعادلة ورشتك الدقيقة أو عبر التصدير المباشر من صقر.',
        },
        {
          id: 'st2',
          stepNumber: '02',
          title: 'الأرشيف (كارت الصنف)',
          description:
            'احفظ وصفة القطعة الكاملة بمقاساتها وخاماتها وتكلفتها في الأرشيف لتعيد تصنيعها وتشغيلها بنفس الدقة في أي وقت.',
        },
        {
          id: 'st3',
          stepNumber: '03',
          title: 'الكتالوج وعروض الأسعار',
          description:
            'صدّر أصنافك المختارة للكتالوج وأصدر عروض أسعار موثقة للعملاء مع العربون ومدة التنفيذ بضغطة واحدة.',
        },
        {
          id: 'st4',
          stepNumber: '04',
          title: 'متجرك المستقل وسوق الشمساوية',
          description:
            'اختر المنتجات التي ترفعها لمتجرك، وحدد بعلامة اختيار ما ترغب بعرضه في سوق الشمساوية ليُراجع ويُعتمد بشارة خضراء واضحة.',
        },
      ],
    },
    crmClients: {
      visible: true,
      badge: 'إدارة علاقات العملاء (CRM الحرفي)',
      titleLine1: 'عميلك مش رقم عابر..',
      titleHighlight: 'ملف متكامل ومستحقات واضحة بدون إحراج',
      description:
        'احفظ مقاسات وألوان وتفضيلات كل عميل، وتابع طلباته من متجرك أو سوق الشمساوية أو البيع الخارجي مع كشف حساب فوري وتواصل واتساب مباشر.',
      bullets: [
        'دليل عملاء مصنّف حسب مصدر الطلب (متجري · سوق الشمساوية · بيع خارجي)',
        'كشف حساب مديونيات وعربون ومتأخرات مع تذكير واتساب مهذب بلمسة واحدة',
        'توثيق كامل لمراحل التنفيذ وأوامر التشغيل ومواعيد التسليم',
      ],
      ctaText: 'نظّم ملفات عملائك الآن',
    },
    smartCatalog: {
      visible: true,
      badge: 'الكتالوج المرجعي وعروض الأسعار',
      titleLine1: 'كتالوج يشرفك قدام زباينك..',
      titleHighlight: 'وعروض أسعار موثقة برقم مسلسل',
      description:
        'ودّع التسعير العشوائي على الورق. أنشئ عرض سعر احترافي يوضح الخامات والمقاسات ومدة التنفيذ وشروط الدفعة المقدمة، وشاركه برابط مباشر.',
      bullets: [
        'عروض أسعار رسمية برقم مسلسل وشروط عربون وتسليم واضحة',
        'تحويل فوري من عرض السعر إلى طلبية وأمر تشغيل وخصم خامات',
        'تصدير ومشاركة سريعة عبر واتساب وبطاقة QR لمتجرك',
      ],
      ctaText: 'صمّم كتالوج ورشتك مجاناً',
    },
    craftStore: {
      visible: true,
      badge: 'سوق الشمساوية متعدد التجار ومتجرك الخاص',
      titleLine1: 'متجرك المستقل بهويتك..',
      titleHighlight: 'مع بوابة مباشرة لسوق الشمساوية المعتمد',
      description:
        'تتحكم بالكامل في سلسلة النشر: من الأرشيف للكتالوج، ومنه تختار المنتجات التي تنشرها في متجرك الخاص، ثم تحدد يدوياً القطع التي تطلب عرضها في سوق الشمساوية مع تتبع حالة القبول والمراجعة.',
      bullets: [
        'متجر رقمي مستقل برابط خاص وشعارك وتخصيص كامل للمقاسات والألوان والعملة',
        'موافقة صريحة من الفنان قبل التصدير لسوق الشمساوية مع شارة خضراء للمنتجات المعتمدة',
        'إعادة مراجعة تلقائية عند تعديل أي منتج معتمد لضمان جودة السوق',
        'ربط مباشر بمخزن المنتجات الجاهزة والخزينة مع تقارير أرباح حقيقية',
      ],
      ctaText: 'افتح متجرك وشارك في السوق',
    },
    toolMaintenance: {
      visible: true,
      badge: 'إدارة الأصول والعدد والصيانة الوقائية',
      titleLine1: 'احمِ ماكيناتك وعِددك..',
      titleHighlight: 'عشان خط الإنتاج ما يعطلش في عز الموسم',
      description:
        'سجل كل ماكينة، نول، فرن، ليزر، أو أداة في ورشتك مع جدول صيانة وقائية وحساب إطفاء القوالب وإهلاك المعدات تلقائياً داخل تكلفة كل قطعة.',
      bullets: [
        'تنبيهات صيانة دورية وتغيير زيوت وسيور وفحص أمان قبل الأعطال المفاجئة',
        'حساب إهلاك المعدات وإطفاء القوالب السيليكون ضمن تكلفة القطعة الواحدة',
        'سجل تاريخي لتكاليف الإصلاح وقيمة الأصول الثابتة في الميزانية',
      ],
      ctaText: 'سجل أصول ورشتك مجاناً',
    },
    suppliersPromo: {
      visible: true,
      badge: '05 · بوابة موردي وتجار ومصانع الخامات (B2B & B2C)',
      titleLine1: 'بتبيع خامات هاند ميد بالجملة أو القطاعي؟',
      titleHighlight: 'فروعك، مخازنك، وكاشير 80 مم في نظام واحد',
      description:
        'بوابة تجارية وتشغيلية متكاملة لموردي الخيوط، الخرز، الريزن، الأخشاب، والجلود: إدارة شجرة فروع ومخزن مركزي، كاشير POS فائق السرعة بدون صور مع بيع بالوزن والكسور، وتحويل مخزني بين الفروع باستلام فعلي على مرحلتين.',
      bullets: [
        'شجرة فروع ومخزن مركزي مع توريد خزائن الفروع لخزينة المالك بضغطة تأكيد',
        'كاشير POS سريع يبيع بالجرام والكسور العشرية (مثل 2.4 كجم) ويطبع ريسيت حراري 80 مم',
        'تحويل بضاعة بين الفروع على مرحلتين (شحن ← تأكيد استلام أو رفض وإرجاع تلقائي بكارت الصنف)',
        'شرائح أسعار كميات متدرجة تلقائياً + مقارنة أسعار الموردين + تثبيت شاشة الفرع Kiosk Lock وشؤون العاملين HR',
      ],
      ctaText: 'سجل كمورد خامات الآن',
    },
    familyProfile: {
      visible: true,
      badge: '06 · مجتمع عيلة الشمساوية وأكاديمية الخبراء والمدربين',
      titleLine1: 'فنان ومورد ومدرب على طبلية واحدة..',
      titleHighlight: 'مع شروحات مدمجة داخل المنصة ومشاركة مباشرة',
      description:
        'منتدى وشات «طبلية عيلة الشمساوية» يجمع الفنانين والموردين والخبراء المدربين: شروحات يوتيوب وفيسبوك وإنستجرام وتيك توك تُشاهد داخل شاشة سينمائية بالمنصة دون خروج للمتصفح، مع إشعار فوري لجميع الفنانين وزرار مشاركة مباشر لكل منشور.',
      communityTitle: 'طبلية العيلة + إشعارات الخبراء والمدربين الفورية',
      communityDesc:
        'عندما ينشر خبير أو مدرب درساً جديداً، يُنشر باسمه مباشرة في طبلية العيلة ويصل إشعار فوري لجميع الفنانين ليضغطوا عليه ويدخلوا المشاهدة والتفاعل والتعليق داخل المنصة.',
      profileTitle: 'صفحتي الشخصية + مستوى المهارة + مشاركة مباشرة',
      profileDesc:
        'حدّد مستواك الحرفي باختبار سريع، اعرض أبرز 6 أعمال بمصفوفة ظهور (فنانين / موردين / عملاء) مع زر مشاركة مباشر لكل منشور، وافتح للخبراء نشر روابط شروحات مدمجة بأمان كامل.',
      ctaText: 'حدّد مستواك وانضم للعيلة الآن',
    },
    reviews: {
      visible: true,
      badge: '07 · حكايات نجاح من قلب ورش ومخازن الشمساوية',
      title: 'صنّاع وموردون نقلوا شغلهم من العشوائية للاستقرار والربح',
      subtitle: 'تجارب واقعية لورش حرفية وتجار خامات اعتمدوا على الأرقام الدقيقة والنظام اليومي.',
      feedbackCtaText: 'شاركنا رأيك أو اقتراحك لتطوير المنظومة',
      items: [
        {
          id: 'rev1',
          quote:
            'قبل الشمساوية كنت ببيع الجدارية بسعر الخامة وبنسى تعب إيدي! المعادلات المصححة وفرز الهامش من الزيادة خلتني أضبط أسعاري وأكسب صح.',
          author: 'مريم فهمي',
          workshop: 'ورشة نغم المكرمية · القاهرة',
          rating: 5,
        },
        {
          id: 'rev2',
          quote:
            'منظومة الخامات الموحدة والحاسبة وفّروا علينا شراء بكر زيادة بيركن في المخزن.. الهدر قل بنسبة 80% وكل صنف بقى له كارت في الأرشيف.',
          author: 'منى عادل',
          workshop: 'ورشة غرزة وسنارة · الإسكندرية',
          rating: 5,
        },
        {
          id: 'rev3',
          quote:
            'بطاقة «هلخصهالك» بتجيب لي الخلاصة في 10 ثواني من غير دائن ومدين.. أعرف ليا بره عند مين وأبعت تذكير واتساب شيك بضغطة.',
          author: 'إبراهيم النوبي',
          workshop: 'ورشة أصيل للخوص والجريد · أسوان',
          rating: 5,
        },
        {
          id: 'rev4',
          quote:
            'شجرة الفروع وكاشير 80 مم والاستلام على مرحلتين بين المخزن والمحلات خلّوا ولا بكرة ولا جنيه يتوهوا بين الفروع.',
          author: 'كريم ناصر',
          workshop: 'شركة النور لتوريد الخامات · قنا',
          rating: 5,
        },
      ],
    },
    whatsNew: {
      visible: true,
      badge: 'تحديثات المنظومة · الإصدار V 5.5',
      title: 'أحدث ما أضفناه: أكاديمية الخبراء، اختبار المستوى، وأدوات النمو الذكية',
      subtitle: 'تطويرات مبنية بالكامل لمضاعفة دخل الفنانين والموردين وتحويل المنظومة لمجتمع تعليمي وتجاري متكامل.',
      items: [
        {
          id: 'wn1',
          tag: 'الخبراء والمدربين',
          version: 'V 5.5',
          title: 'اختبار تحديد المستوى + شروحات سوشيال مدمجة داخل المنصة',
          description:
            'فنان مبتدئ أم خبير ومدرب؟ افتح نشر شروحات يوتيوب وفيسبوك وإنستجرام وتيك توك داخل مشغل سينمائي بالمنصة بدون مغادرة التطبيق مع إشعار فوري لجميع الفنانين في طبلية العيلة.',
        },
        {
          id: 'wn2',
          tag: 'أدوات نمو الورش',
          version: 'V 5.5',
          title: '5 أدوات نمو للفنانين: تقويم، شركات، جواز QR، شراء تعاوني وريلز',
          description:
            'خطط طاقة ورشتك الأسبوعية، سعّر طلبيات هدايا الشركات بالجملة، اطبع جواز سفر QR لمنتجك، انضم لحملات الشراء التعاوني للخامات، وولّد سكريبت ريلز 30 ثانية وبوستات تسويقية فوراً.',
        },
        {
          id: 'wn3',
          tag: 'أدوات نمو الموردين',
          version: 'V 5.5',
          title: 'سقف الائتمان، جرد الباركود بالموبايل، تصفية البواقي ورادار الطلب',
          description:
            'تحكّم في الحد الائتماني لكل ورشة، اجرد مخزنك بمسح الباركود، صفّي بواقي الكراتين بحزم سريعة، وتنبّأ بالخامات الأكثر طلباً قبل نفادها مع مشاركة مباشرة لكل منشوراتك.',
        },
      ],
    },
    faq: {
      visible: true,
      badge: 'أسئلة شائعة وإجابات واضحة',
      title: 'كل ما يدور في بالك قبل فتح ورشتك أو بوابة موردك',
      subtitle: 'إجابات مباشرة عن منظومة الخامات، المعادلات، سوق الشمساوية، بوابة الموردين، وأمان بياناتك.',
      items: [
        {
          id: 'fq1',
          q: 'كيف تعمل منظومة الخامات الموحدة الـ 395؟ وهل أقدر أضيف خامتي الخاصة؟',
          a: 'تبحث بالاسم أو الكود المختصر (مثل TH للخيوط أو WD للأخشاب) وتستورد لورشتك ما تحتاجه فقط. وإذا لم تجد خامة تضيفها فوراً فتأخذ كوداً جديداً وتظهر لورشتك مباشرة وتُرسل للمراجعة، وأي تعديل أو حذف تقوم به يسري على قائمتك الخاصة فقط دون التأثير على بقية المنظومة.',
        },
        {
          id: 'fq2',
          q: 'ما هو مسار المنتج الصحيح من الخامة وحتى سوق الشمساوية؟',
          a: 'المسار منظم بوضوح: (1) إدخال أو استيراد الخامات ← (2) التسعير في حاسبة التكاليف (أو عبر التصدير من صقر) ← (3) الحفظ في الأرشيف ككارت صنف معتمد ← (4) النقل للكتالوج وتحديد المنتجات التي تصدرها لمتجرك ← (5) اختيار المنتجات التي تطلب عرضها في سوق الشمساوية ليراجعها السوبر أدمن وتظهر لك بشارة خضراء معتمدة.',
        },
        {
          id: 'fq3',
          q: 'يعني إيه بطاقة «هلخصهالك» وهل موجودة للورش والموردين؟',
          a: 'نعم، متاحة للورش وللموردين متعددين الفروع. تعطيك خلاصة الخزائن (كاش / إنستاباي / محافظ وعُهد فروع)، المستحقات لدى العملاء مع عدد أيام التأخير وزر «تذكير لطيف بالواتساب»، ما علينا للموردين والمصانع، وحركة المخزون الأسرع والأبطأ بدون أي تعقيد محاسبي.',
        },
        {
          id: 'fq4',
          q: 'ما الفرق بين المعادلات الجديدة ث1–ث6 والتسعير التقليدي؟',
          a: 'المعادلات الجديدة تمنع تماماً خطأ تكرار الهالك فوق كفاءة القص، تستبعد وقت التجفيف الهوائي من أجر اليد العاملة، تحسب طاقة الأفران والماكينات وإطفاء القوالب وتوزع تكلفة الدفعة على القطع السليمة فقط، وتفصل بوضوح بين هامش الربح من سعر البيع (Margin) والزيادة على التكلفة (Markup).',
        },
        {
          id: 'fq5',
          q: 'كيف تضمن بوابة الموردين عدم ضياع البضاعة عند التحويل بين الفروع؟',
          a: 'يعتمد النظام على التحويل بخطوتين: عند شحن خامات من المخزن الرئيسي لفرع، تُخصم من الراسل وتقف في قائمة «قيد الاستلام»، ولا تدخل رصيد الفرع إلا بعد تأكيد أمين الفرع أو المالك (وفي حالة الرفض تعود للراسل تلقائياً مع قيد موثق في كارت الصنف).',
        },
        {
          id: 'fq6',
          q: 'ما الفرق بين صقر الشمساوية وشموسة داخل المنظومة؟',
          a: 'صقر هو المستشار الهندسي والتسعيري: يحسب خامات وتكاليف الـ 50+ ورشة ويصدر التحليل مباشرة لحاسبة التكاليف. أما شموسة فهي مديرة العمليات اليومية: مرتبطة بأرصدة خزينتك ومخزنك وفروعك، تشرح لك «هلخصهالك»، وتدلك على كل شاشة وزرار في المنظومة.',
        },
        {
          id: 'fq7',
          q: 'كيف تعمل صلاحيات «الخبير والمدرب» ونشر الفيديوهات المدمجة؟',
          a: 'عند التسجيل أو من صفحتك الشخصية تجتاز اختبار تحديد المستوى وتختار «خبير ومدرب». تُفتح لك مساحة نشر شروحات بروابط يوتيوب أو فيسبوك أو إنستجرام أو تيك توك (بعد معرض الصور الـ 6)، وتُعرض الفيديوهات داخل شاشة سينمائية بالمنظومة بدون خروج لمتصفح خارجي، وتنزل تلقائياً باسمك في طبلية العيلة مع إشعار فوري لكل الفنانين.',
        },
      ],
    },
    finalCta: {
      visible: true,
      title: 'جاهز تنقل ورشتك أو تجارتك في الخامات لنظام حقيقي يحفظ حقك؟',
      subtitle:
        'افتح حسابك الآن مجاناً — سواء كنت فناناً حرفياً أو مورد خامات متعدد الفروع — وابدأ بحسابات دقيقة ومنظومة عمل تشرّف براندك.',
      ctaText: 'افتح حسابك الآن مجاناً',
    },
    footer: {
      brandTitle: 'منظومة الشمساوية',
      brandSubtitle: 'نظام التشغيل والتسعير والمحاسبة وسوق الحرف اليدوية وموردي الخامات',
      copyrightText: 'صُنع بإتقان بأيادٍ مصرية لدعم الحرفيين وصنّاع الإبداع وموردي الخامات © 2026',
      subTagline: 'منظومة الشمساوية · شركة الشمس كرافت',
    },
  },
  welcomeGate: {
    headlineLine1: 'يا مرحب بيك في مطرح الفن والجدعنة..',
    headlineHighlight: 'نورت عيلة الشمساوية',
    description:
      'المنظومة الأولى المصممة على يد حرفيين لأجل صناع وفناني وموردي مصر والوطن العربي.. هنا حساباتك مضبوطة، خاماتك موحدة، ومساعدك الذكي دايماً جنبك.',
    ctaText: 'ادخل إلى منظومة الشمساوية',
    anthemHintText: 'يصاحبه نشيد المنظومة الترحيبي',
  },
  aboutPageConfig: DEFAULT_ABOUT_PAGE_CMS,
};

const LANDING_CMS_STORAGE_KEY = 'alshams_landing_cms_config';

export function normalizeLandingCmsConfig(raw?: Partial<LandingCmsConfig> | null): LandingCmsConfig {
  const r = (raw || {}) as Partial<LandingCmsConfig>;
  const isLegacyRevision = !r.cmsRevision || r.cmsRevision < 7;
  const rawDesign = r.designConfig;

  return {
    cmsRevision: 7,
    designConfig: {
      activePreset: rawDesign?.activePreset || DEFAULT_DESIGN_CONFIG.activePreset,
      accentTheme: rawDesign?.accentTheme || DEFAULT_DESIGN_CONFIG.accentTheme,
      heroImageUrl: normalizeLandingMediaUrl(rawDesign?.heroImageUrl, DEFAULT_LANDING_MEDIA.heroImageUrl),
      materialsImageUrl: normalizeLandingMediaUrl(rawDesign?.materialsImageUrl, DEFAULT_LANDING_MEDIA.materialsImageUrl),
      supplierImageUrl: normalizeLandingMediaUrl(rawDesign?.supplierImageUrl, DEFAULT_LANDING_MEDIA.supplierImageUrl),
      injectedTemplate: {
        enabled: Boolean(rawDesign?.injectedTemplate?.enabled),
        name: rawDesign?.injectedTemplate?.name || DEFAULT_DESIGN_CONFIG.injectedTemplate.name,
        html: typeof rawDesign?.injectedTemplate?.html === 'string' ? rawDesign.injectedTemplate.html : '',
        css: typeof rawDesign?.injectedTemplate?.css === 'string' ? rawDesign.injectedTemplate.css : '',
        autoHydrate: rawDesign?.injectedTemplate?.autoHydrate !== false,
        updatedAt: rawDesign?.injectedTemplate?.updatedAt,
        history: Array.isArray(rawDesign?.injectedTemplate?.history)
          ? rawDesign!.injectedTemplate!.history!.slice(0, 8)
          : [],
      },
    },
    brandAssets: {
      platformLogo: {
        light: r.brandAssets?.platformLogo?.light || DEFAULT_BRAND_ASSETS.platformLogo.light,
        dark: r.brandAssets?.platformLogo?.dark || DEFAULT_BRAND_ASSETS.platformLogo.dark,
      },
      brandIcon: {
        light: r.brandAssets?.brandIcon?.light || DEFAULT_BRAND_ASSETS.brandIcon.light,
        dark: r.brandAssets?.brandIcon?.dark || DEFAULT_BRAND_ASSETS.brandIcon.dark,
      },
      falconMascot: {
        light: r.brandAssets?.falconMascot?.light || DEFAULT_BRAND_ASSETS.falconMascot.light,
        dark: r.brandAssets?.falconMascot?.dark || DEFAULT_BRAND_ASSETS.falconMascot.dark,
      },
      shamousaMascot: {
        light: r.brandAssets?.shamousaMascot?.light || DEFAULT_BRAND_ASSETS.shamousaMascot.light,
        dark: r.brandAssets?.shamousaMascot?.dark || DEFAULT_BRAND_ASSETS.shamousaMascot.dark,
      },
    },
    header: isLegacyRevision
      ? { ...DEFAULT_LANDING_CMS_CONFIG.header }
      : {
          ...DEFAULT_LANDING_CMS_CONFIG.header,
          ...(r.header || {}),
          navLinks:
            Array.isArray(r.header?.navLinks) && r.header!.navLinks.length > 0
              ? r.header!.navLinks
              : DEFAULT_LANDING_CMS_CONFIG.header.navLinks,
        },
    hero: isLegacyRevision
      ? { ...DEFAULT_LANDING_CMS_CONFIG.hero }
      : {
          ...DEFAULT_LANDING_CMS_CONFIG.hero,
          ...(r.hero || {}),
          metrics:
            Array.isArray(r.hero?.metrics) && r.hero!.metrics!.length > 0
              ? r.hero!.metrics
              : DEFAULT_LANDING_CMS_CONFIG.hero.metrics,
        },
    sections: {
      unifiedEngine: isLegacyRevision
        ? { ...DEFAULT_LANDING_CMS_CONFIG.sections.unifiedEngine! }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.unifiedEngine!,
            ...(r.sections?.unifiedEngine || {}),
            cards:
              Array.isArray(r.sections?.unifiedEngine?.cards) && r.sections!.unifiedEngine!.cards.length > 0
                ? r.sections!.unifiedEngine!.cards
                : DEFAULT_LANDING_CMS_CONFIG.sections.unifiedEngine!.cards,
            pipelineSteps:
              Array.isArray(r.sections?.unifiedEngine?.pipelineSteps) &&
              r.sections!.unifiedEngine!.pipelineSteps.length > 0
                ? r.sections!.unifiedEngine!.pipelineSteps
                : DEFAULT_LANDING_CMS_CONFIG.sections.unifiedEngine!.pipelineSteps,
          },
      safeAccounts: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.safeAccounts,
            visible: r.sections?.safeAccounts?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.safeAccounts,
            ...(r.sections?.safeAccounts || {}),
            cards:
              Array.isArray(r.sections?.safeAccounts?.cards) && r.sections!.safeAccounts!.cards.length > 0
                ? r.sections!.safeAccounts!.cards
                : DEFAULT_LANDING_CMS_CONFIG.sections.safeAccounts.cards,
          },
      aiPartners: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.aiPartners,
            visible: r.sections?.aiPartners?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.aiPartners,
            ...(r.sections?.aiPartners || {}),
          },
      craftLifecycle: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.craftLifecycle,
            visible: r.sections?.craftLifecycle?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.craftLifecycle,
            ...(r.sections?.craftLifecycle || {}),
            steps:
              Array.isArray(r.sections?.craftLifecycle?.steps) && r.sections!.craftLifecycle!.steps.length > 0
                ? r.sections!.craftLifecycle!.steps
                : DEFAULT_LANDING_CMS_CONFIG.sections.craftLifecycle.steps,
          },
      crmClients: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.crmClients,
            visible: r.sections?.crmClients?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.crmClients,
            ...(r.sections?.crmClients || {}),
            bullets:
              Array.isArray(r.sections?.crmClients?.bullets) && r.sections!.crmClients!.bullets.length > 0
                ? r.sections!.crmClients!.bullets
                : DEFAULT_LANDING_CMS_CONFIG.sections.crmClients.bullets,
          },
      smartCatalog: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.smartCatalog,
            visible: r.sections?.smartCatalog?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.smartCatalog,
            ...(r.sections?.smartCatalog || {}),
            bullets:
              Array.isArray(r.sections?.smartCatalog?.bullets) && r.sections!.smartCatalog!.bullets.length > 0
                ? r.sections!.smartCatalog!.bullets
                : DEFAULT_LANDING_CMS_CONFIG.sections.smartCatalog.bullets,
          },
      craftStore: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.craftStore,
            visible: r.sections?.craftStore?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.craftStore,
            ...(r.sections?.craftStore || {}),
            bullets:
              Array.isArray(r.sections?.craftStore?.bullets) && r.sections!.craftStore!.bullets.length > 0
                ? r.sections!.craftStore!.bullets
                : DEFAULT_LANDING_CMS_CONFIG.sections.craftStore.bullets,
          },
      toolMaintenance: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.toolMaintenance,
            visible: r.sections?.toolMaintenance?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.toolMaintenance,
            ...(r.sections?.toolMaintenance || {}),
            bullets:
              Array.isArray(r.sections?.toolMaintenance?.bullets) && r.sections!.toolMaintenance!.bullets.length > 0
                ? r.sections!.toolMaintenance!.bullets
                : DEFAULT_LANDING_CMS_CONFIG.sections.toolMaintenance.bullets,
          },
      suppliersPromo: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.suppliersPromo,
            visible: r.sections?.suppliersPromo?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.suppliersPromo,
            ...(r.sections?.suppliersPromo || {}),
            bullets:
              Array.isArray(r.sections?.suppliersPromo?.bullets) && r.sections!.suppliersPromo!.bullets.length > 0
                ? r.sections!.suppliersPromo!.bullets
                : DEFAULT_LANDING_CMS_CONFIG.sections.suppliersPromo.bullets,
          },
      familyProfile: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.familyProfile!,
            visible: r.sections?.familyProfile?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.familyProfile!,
            ...(r.sections?.familyProfile || {}),
          },
      reviews: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.reviews,
            visible: r.sections?.reviews?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.reviews,
            ...(r.sections?.reviews || {}),
            items:
              Array.isArray(r.sections?.reviews?.items) && r.sections!.reviews!.items.length > 0
                ? r.sections!.reviews!.items
                : DEFAULT_LANDING_CMS_CONFIG.sections.reviews.items,
          },
      whatsNew: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.whatsNew,
            visible: r.sections?.whatsNew?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.whatsNew,
            ...(r.sections?.whatsNew || {}),
            items:
              Array.isArray(r.sections?.whatsNew?.items) && r.sections!.whatsNew!.items.length > 0
                ? r.sections!.whatsNew!.items
                : DEFAULT_LANDING_CMS_CONFIG.sections.whatsNew.items,
          },
      faq: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.faq,
            visible: r.sections?.faq?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.faq,
            ...(r.sections?.faq || {}),
            items:
              Array.isArray(r.sections?.faq?.items) && r.sections!.faq!.items.length > 0
                ? r.sections!.faq!.items
                : DEFAULT_LANDING_CMS_CONFIG.sections.faq.items,
          },
      finalCta: isLegacyRevision
        ? {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.finalCta,
            visible: r.sections?.finalCta?.visible ?? true,
          }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.finalCta,
            ...(r.sections?.finalCta || {}),
          },
      footer: isLegacyRevision
        ? { ...DEFAULT_LANDING_CMS_CONFIG.sections.footer }
        : {
            ...DEFAULT_LANDING_CMS_CONFIG.sections.footer,
            ...(r.sections?.footer || {}),
          },
    },
    welcomeGate: {
      ...DEFAULT_LANDING_CMS_CONFIG.welcomeGate,
      ...(r.welcomeGate || {}),
    },
    aboutPageConfig: {
      pageHeaderTitle: r.aboutPageConfig?.pageHeaderTitle || DEFAULT_ABOUT_PAGE_CMS.pageHeaderTitle,
      themePreset: r.aboutPageConfig?.themePreset || DEFAULT_ABOUT_PAGE_CMS.themePreset,
      sectionOrder: Array.isArray(r.aboutPageConfig?.sectionOrder)
        ? r.aboutPageConfig!.sectionOrder
        : [...DEFAULT_ABOUT_SECTION_ORDER],
      hiddenSectionIds: Array.isArray(r.aboutPageConfig?.hiddenSectionIds)
        ? r.aboutPageConfig!.hiddenSectionIds
        : [],
      customSections: Array.isArray(r.aboutPageConfig?.customSections)
        ? r.aboutPageConfig!.customSections.filter((s): s is AboutCustomSection => Boolean(s && s.id))
        : [],
      typography: {
        ...DEFAULT_ABOUT_PAGE_CMS.typography!,
        ...(r.aboutPageConfig?.typography || {}),
      },
      colors: {
        ...DEFAULT_ABOUT_PAGE_CMS.colors,
        ...(r.aboutPageConfig?.colors || {}),
      },
      og: {
        ...DEFAULT_ABOUT_PAGE_CMS.og,
        ...(r.aboutPageConfig?.og || {}),
        imageUrl:
          !r.aboutPageConfig?.og?.imageUrl ||
          r.aboutPageConfig.og.imageUrl === '/assets/about/family-group-og.png' ||
          r.aboutPageConfig.og.imageUrl === '/og-image.jpg'
            ? '/assets/about/family-group-og.jpg'
            : r.aboutPageConfig.og.imageUrl,
      },
      hero: {
        ...DEFAULT_ABOUT_PAGE_CMS.hero,
        ...(r.aboutPageConfig?.hero || {}),
      },
      origin: {
        ...DEFAULT_ABOUT_PAGE_CMS.origin,
        ...(r.aboutPageConfig?.origin || {}),
      },
      founder: {
        ...DEFAULT_ABOUT_PAGE_CMS.founder,
        ...(r.aboutPageConfig?.founder || {}),
      },
      tygos: {
        ...DEFAULT_ABOUT_PAGE_CMS.tygos,
        ...(r.aboutPageConfig?.tygos || {}),
      },
      familyHeart: {
        ...DEFAULT_ABOUT_PAGE_CMS.familyHeart,
        ...(r.aboutPageConfig?.familyHeart || {}),
      },
      ecosystem: {
        ...DEFAULT_ABOUT_PAGE_CMS.ecosystem,
        ...(r.aboutPageConfig?.ecosystem || {}),
      },
      vision: {
        ...DEFAULT_ABOUT_PAGE_CMS.vision,
        ...(r.aboutPageConfig?.vision || {}),
      },
      finalInvitation: {
        ...DEFAULT_ABOUT_PAGE_CMS.finalInvitation,
        ...(r.aboutPageConfig?.finalInvitation || {}),
      },
    },
    updatedAt: r.updatedAt,
  };
}

let inMemoryLandingCmsCache: LandingCmsConfig | null = null;

export function syncBrandFaviconFromCms(cfg: LandingCmsConfig): void {
  if (typeof document === 'undefined') return;
  try {
    const isDark = document.documentElement.classList.contains('dark');
    const iconSrc = isDark
      ? cfg.brandAssets?.brandIcon?.dark || cfg.brandAssets?.brandIcon?.light
      : cfg.brandAssets?.brandIcon?.light || cfg.brandAssets?.brandIcon?.dark;
    if (!iconSrc) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    if (link.href !== iconSrc) {
      link.href = iconSrc;
    }
  } catch {}
}

export function getStoredLandingCmsConfig(): LandingCmsConfig {
  if (typeof window === 'undefined') return inMemoryLandingCmsCache || DEFAULT_LANDING_CMS_CONFIG;
  try {
    const raw = localStorage.getItem(LANDING_CMS_STORAGE_KEY);
    if (raw) {
      const normalized = normalizeLandingCmsConfig(JSON.parse(raw));
      if (
        inMemoryLandingCmsCache?.updatedAt &&
        normalized.updatedAt &&
        new Date(inMemoryLandingCmsCache.updatedAt).getTime() >
          new Date(normalized.updatedAt).getTime()
      ) {
        return inMemoryLandingCmsCache;
      }
      inMemoryLandingCmsCache = normalized;
      return normalized;
    }
  } catch {}
  return inMemoryLandingCmsCache || DEFAULT_LANDING_CMS_CONFIG;
}

export function saveStoredLandingCmsConfig(cfg: LandingCmsConfig): LandingCmsConfig {
  const normalized = normalizeLandingCmsConfig({
    ...cfg,
    updatedAt: cfg.updatedAt || new Date().toISOString(),
  });
  inMemoryLandingCmsCache = normalized;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LANDING_CMS_STORAGE_KEY, JSON.stringify(normalized));
    } catch (storageErr) {
      console.warn('[LandingCMS] localStorage write warning (using memory cache):', storageErr);
    }
    syncBrandFaviconFromCms(normalized);
    try {
      window.dispatchEvent(new CustomEvent('alshams_landing_cms_updated', { detail: normalized }));
    } catch {}
  }
  return normalized;
}
