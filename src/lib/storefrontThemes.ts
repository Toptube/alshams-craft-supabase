import {
  RawThemeConfig,
  TYGOS_64_RAW_THEMES,
  TYGOS_ARCHITECTURE_INFO,
  TygosLayoutArchitecture,
} from '../data/tygosThemes64';
import type { WelcomeOfferPopupConfig } from '../components/common/WelcomeOfferPopupModal';

export type ClassicStorefrontThemeId =
  | 'shams_sand'
  | 'royal_navy'
  | 'emerald_linen'
  | 'rose_clay'
  | 'midnight_gallery'
  | 'clean_alabaster'
  | 'arch_boutique'
  | 'bento_studio'
  | 'cinema_lookbook'
  | 'pop_atelier';

export type StorefrontThemeId = ClassicStorefrontThemeId | (string & {});

export type StorefrontHeroLayout =
  | 'editorial_split'
  | 'centered_maison'
  | 'botanical_airy'
  | 'gallery_magazine'
  | 'noir_spotlight'
  | 'swiss_minimal'
  | 'arch_crest'
  | 'bento_mosaic'
  | 'cinema_carousel'
  | 'pop_kinetic';

export type StorefrontCardLayout =
  | 'classic'
  | 'arch_dome'
  | 'bento_featured'
  | 'horizontal_split'
  | 'polaroid_pop'
  | 'editorial_tall';

export type StorefrontCategoryLayout =
  | 'buttons'
  | 'circular_medallions'
  | 'floating_glass'
  | 'brutalist_tabs';

export interface StoreThemeOverrides {
  paletteId?: string;
  pageBg?: string;
  surfaceBg?: string;
  softBg?: string;
  borderColor?: string;
  inkColor?: string;
  mutedColor?: string;
  accentBg?: string;
  accentInk?: string;
  displayFont?: string;
  bodyFont?: string;
  enDisplayFont?: string;
  enBodyFont?: string;
  headingWeight?: number;
  bodyWeight?: number;
  headingScale?: number;
  bodyScale?: number;
  heroLayout?: StorefrontHeroLayout;
  cardLayout?: StorefrontCardLayout;
  categoryLayout?: StorefrontCategoryLayout;
  cardRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'arch';
  cardStyle?: 'elevated' | 'bordered' | 'minimal' | 'glass' | 'polaroid';
  imageAspect?: 'square' | 'portrait' | 'landscape';
  mode?: 'auto' | 'light' | 'dark';
  motionMode?: 'static' | 'kinetic' | '3d';
  tilt3D?: boolean;
  shineEffect?: boolean;
  backdropImageUrl?: string;
  backdropOpacity?: number;
  backdropScrimOpacity?: number;
  backdropBlur?: number;
  welcomeOfferPopup?: WelcomeOfferPopupConfig;
}

export interface StorefrontThemeSpec {
  id: StorefrontThemeId;
  nameAr: string;
  shortNameAr: string;
  englishSignature: string;
  architectureTagAr: string;
  taglineAr: string;
  bestForAr: string;
  isDarkTheme: boolean;
  heroLayout: StorefrontHeroLayout;
  cardLayout: StorefrontCardLayout;
  categoryLayout: StorefrontCategoryLayout;
  showKineticTicker?: boolean;
  // Unified catalog metadata
  source: 'classic' | 'tygos';
  craftCategory: string;
  architecture?: TygosLayoutArchitecture;
  displayFont?: string;
  bodyFont?: string;
  enDisplayFont?: string;
  enBodyFont?: string;
  headingWeight?: number;
  bodyWeight?: number;
  headingScale?: number;
  bodyScale?: number;
  motionMode?: 'static' | 'kinetic' | '3d';
  tilt3D?: boolean;
  shineEffect?: boolean;
  backdropImageUrl?: string;
  backdropOpacity?: number;
  backdropScrimOpacity?: number;
  backdropBlur?: number;
  welcomeOfferPopup?: WelcomeOfferPopupConfig;
  cardStyle?: 'elevated' | 'bordered' | 'minimal' | 'glass' | 'polaroid';
  headerStyle?: 'centered' | 'split' | 'minimal';
  imageAspect?: 'square' | 'portrait' | 'landscape';
  // Core 60-30-10 Palette (WCAG AA Verified)
  pageBg: string;
  surfaceBg: string;
  softBg: string;
  borderColor: string;
  inkColor: string;
  mutedColor: string;
  // Primary Action
  accentBg: string;
  accentHover: string;
  accentInk: string;
  accentText: string;
  // Hero Surface
  heroBg: string;
  heroBorder: string;
  heroSubtleTint: string;
  // Price & Highlight
  priceColor: string;
  badgeBg: string;
  badgeInk: string;
  // Structural Geometry Classes (distinct visual architecture per theme)
  cardRadiusClass: string;
  buttonRadiusClass: string;
  inputRadiusClass: string;
  cardShadowClass: string;
  heroAlignClass: string;
  titleWeightClass: string;
  imageFrameClass: string;
  defaultLayoutCols?: 1 | 2 | 3;
}

// ============================================================================
// Color math helpers (safe contrast & subtle shading for 64 Tygos + overrides)
// ============================================================================
function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function toHexRgb(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function adjustHexBrightness(hex: string, factor: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  if (factor >= 0) {
    return toHexRgb(
      rgb[0] + (255 - rgb[0]) * factor,
      rgb[1] + (255 - rgb[1]) * factor,
      rgb[2] + (255 - rgb[2]) * factor
    );
  }
  const f = 1 + factor;
  return toHexRgb(rgb[0] * f, rgb[1] * f, rgb[2] * f);
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(234, 88, 12, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function isHexColorDark(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum < 0.48;
}

export function getReadableOnColor(bgHex: string): string {
  return isHexColorDark(bgHex) ? '#FFFFFF' : '#141210';
}

// ============================================================================
// 1. EXISTING 10 CLASSIC AL-SHAMSAWIYAH THEMES (100% PRESERVED)
// ============================================================================
export const CLASSIC_STOREFRONT_THEMES: Record<ClassicStorefrontThemeId, StorefrontThemeSpec> = {
  arch_boutique: {
    id: 'arch_boutique',
    nameAr: 'أقواس البوتيك الملكي',
    shortNameAr: 'الملكي',
    englishSignature: 'Arch & Medallion Boutique',
    architectureTagAr: 'إطارات مقوّسة + أيقونات دائرية',
    taglineAr: 'صور منتجات داخل أقواس معمارية أنيقة وتصنيفات دائرية بروح البوتيكات الباريسية والعربية الفاخرة',
    bestForAr: 'الديكور اليدوي، الخزف، العطور، الهدايا، والمكرمية الراقية',
    isDarkTheme: false,
    heroLayout: 'arch_crest',
    cardLayout: 'arch_dome',
    categoryLayout: 'circular_medallions',
    source: 'classic',
    craftCategory: 'أثاث وديكور منزلي',
    architecture: 'heritage-souq',
    displayFont: 'Amiri',
    bodyFont: 'Cairo',
    cardStyle: 'elevated',
    headerStyle: 'centered',
    imageAspect: 'portrait',
    pageBg: '#FAF6F0',
    surfaceBg: '#FFFFFF',
    softBg: '#F1E9DD',
    borderColor: '#DFD2C0',
    inkColor: '#2A2118',
    mutedColor: '#6F5E4C',
    accentBg: '#8B5E34',
    accentHover: '#6E4826',
    accentInk: '#FFFFFF',
    accentText: '#8B5E34',
    heroBg: '#F5EDE2',
    heroBorder: '#D5C3AA',
    heroSubtleTint: 'rgba(139, 94, 52, 0.08)',
    priceColor: '#6E4826',
    badgeBg: '#2A2118',
    badgeInk: '#F5E6D3',
    cardRadiusClass: 'rounded-t-[110px] rounded-b-3xl',
    buttonRadiusClass: 'rounded-full',
    inputRadiusClass: 'rounded-full',
    cardShadowClass: 'shadow-sm hover:shadow-xl',
    heroAlignClass: 'text-center items-center',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[4/5]',
  },

  bento_studio: {
    id: 'bento_studio',
    nameAr: 'بنتو التفاعلي الحديث',
    shortNameAr: 'بنتو',
    englishSignature: 'Interactive Bento Studio',
    architectureTagAr: 'شبكة بنتو + بطاقة رئيسية عريضة',
    taglineAr: 'تخطيط بنتو عالمي يقسم الواجهة لبطاقات ذكية تفاعلية مع إبراز أول منتج في عرض بانورامي واسع',
    bestForAr: 'البراندات العصرية، الموردين، الإلكترونيات الحرفية، والورش الحديثة',
    isDarkTheme: false,
    heroLayout: 'bento_mosaic',
    cardLayout: 'bento_featured',
    categoryLayout: 'floating_glass',
    source: 'classic',
    craftCategory: 'هدايا ومنتجات متعددة',
    architecture: 'bento-showcase',
    displayFont: 'Cairo',
    bodyFont: 'Cairo',
    cardStyle: 'bordered',
    headerStyle: 'split',
    imageAspect: 'landscape',
    pageBg: '#F1F5F9',
    surfaceBg: '#FFFFFF',
    softBg: '#E6EEF8',
    borderColor: '#CBD5E1',
    inkColor: '#0F172A',
    mutedColor: '#475569',
    accentBg: '#2563EB',
    accentHover: '#1D4ED8',
    accentInk: '#FFFFFF',
    accentText: '#1D4ED8',
    heroBg: '#F1F5F9',
    heroBorder: '#CBD5E1',
    heroSubtleTint: 'rgba(37, 99, 235, 0.07)',
    priceColor: '#0F172A',
    badgeBg: '#0F172A',
    badgeInk: '#FFFFFF',
    cardRadiusClass: 'rounded-3xl',
    buttonRadiusClass: 'rounded-2xl',
    inputRadiusClass: 'rounded-2xl',
    cardShadowClass: 'shadow-sm hover:shadow-xl',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[4/3]',
  },

  cinema_lookbook: {
    id: 'cinema_lookbook',
    nameAr: 'لوك بوك العرض الجانبي',
    shortNameAr: 'سينمائي',
    englishSignature: 'Cinematic Side-Lookbook',
    architectureTagAr: 'شريط عرض أفقي + بطاقات جانبية',
    taglineAr: 'معرض سينمائي داكن يبدأ بشريط تقليب أفقي لأبرز القطع، وتحته بطاقات جانبية (صورة على اليمين والتفاصيل على اليسار)',
    bestForAr: 'الجلود، المجوهرات، الريزن، التحف الفاخرة، والأزياء اليدوية',
    isDarkTheme: true,
    heroLayout: 'cinema_carousel',
    cardLayout: 'horizontal_split',
    categoryLayout: 'floating_glass',
    source: 'classic',
    craftCategory: 'مصنوعات جلدية',
    architecture: 'museum-strip',
    displayFont: 'Tajawal',
    bodyFont: 'Cairo',
    cardStyle: 'elevated',
    headerStyle: 'split',
    imageAspect: 'square',
    pageBg: '#14100D',
    surfaceBg: '#1F1814',
    softBg: '#2B211B',
    borderColor: '#433329',
    inkColor: '#FAF3EB',
    mutedColor: '#C6B3A4',
    accentBg: '#E09F3E',
    accentHover: '#C8892B',
    accentInk: '#14100D',
    accentText: '#F0B85A',
    heroBg: '#191310',
    heroBorder: '#433329',
    heroSubtleTint: 'rgba(224, 159, 62, 0.1)',
    priceColor: '#F4C46D',
    badgeBg: '#E09F3E',
    badgeInk: '#14100D',
    cardRadiusClass: 'rounded-2xl',
    buttonRadiusClass: 'rounded-xl',
    inputRadiusClass: 'rounded-xl',
    cardShadowClass: 'shadow-lg hover:shadow-2xl',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-black tracking-wide',
    imageFrameClass: 'aspect-square',
  },

  pop_atelier: {
    id: 'pop_atelier',
    nameAr: 'ستوديو البولارويد الحر',
    shortNameAr: 'بولارويد',
    englishSignature: 'Polaroid Kinetic Studio',
    architectureTagAr: 'إطارات بولارويد + شريط متحرك + ظلال هندسية',
    taglineAr: 'تصميم تفاعلي مبهج بظلال هندسية جريئة، إطارات بولارويد فنية للصور، وشريط إعلاني متحرك يخطف العين',
    bestForAr: 'الهدايا المبتكرة، الإكسسوارات، الكروشيه، الألعاب اليدوية، والملابس',
    isDarkTheme: false,
    heroLayout: 'pop_kinetic',
    cardLayout: 'polaroid_pop',
    categoryLayout: 'brutalist_tabs',
    showKineticTicker: true,
    source: 'classic',
    craftCategory: 'أزياء وإكسسوارات يدوية',
    architecture: 'gallery-masonry',
    displayFont: 'Changa',
    bodyFont: 'Cairo',
    cardStyle: 'polaroid',
    headerStyle: 'split',
    imageAspect: 'landscape',
    pageBg: '#FFF8EB',
    surfaceBg: '#FFFFFF',
    softBg: '#FEEFD2',
    borderColor: '#18181B',
    inkColor: '#18181B',
    mutedColor: '#52525B',
    accentBg: '#E11D48',
    accentHover: '#BE123C',
    accentInk: '#FFFFFF',
    accentText: '#E11D48',
    heroBg: '#FFF0D4',
    heroBorder: '#18181B',
    heroSubtleTint: 'rgba(225, 29, 72, 0.08)',
    priceColor: '#18181B',
    badgeBg: '#FACC15',
    badgeInk: '#18181B',
    cardRadiusClass: 'rounded-2xl',
    buttonRadiusClass: 'rounded-full',
    inputRadiusClass: 'rounded-2xl',
    cardShadowClass: 'shadow-[4px_4px_0px_#18181B] hover:shadow-[2px_2px_0px_#18181B]',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[4/3]',
  },

  shams_sand: {
    id: 'shams_sand',
    nameAr: 'الأتيليه الدافئ',
    shortNameAr: 'دافئ',
    englishSignature: 'Atelier Editorial',
    architectureTagAr: 'كلاسيكي متوازن',
    taglineAr: 'رملي دافئ ونحاسي فني مستوحى من الأتيليهات الحرفية العالمية',
    bestForAr: 'المكرمية، الخزف، السجاد اليدوي، والديكور التراثي',
    isDarkTheme: false,
    heroLayout: 'editorial_split',
    cardLayout: 'classic',
    categoryLayout: 'buttons',
    source: 'classic',
    craftCategory: 'منسوجات ونول',
    architecture: 'editorial-split',
    displayFont: 'Cairo',
    bodyFont: 'Cairo',
    cardStyle: 'bordered',
    headerStyle: 'split',
    imageAspect: 'landscape',
    pageBg: '#F4EFE6',
    surfaceBg: '#FBF8F2',
    softBg: '#ECE5D8',
    borderColor: '#D8CEBC',
    inkColor: '#161310',
    mutedColor: '#5B5349',
    accentBg: '#C2410C',
    accentHover: '#9A3412',
    accentInk: '#FFFFFF',
    accentText: '#B43E0C',
    heroBg: '#FBF8F2',
    heroBorder: '#D8CEBC',
    heroSubtleTint: 'rgba(194, 65, 12, 0.06)',
    priceColor: '#161310',
    badgeBg: '#161310',
    badgeInk: '#FBBF24',
    cardRadiusClass: 'rounded-2xl',
    buttonRadiusClass: 'rounded-xl',
    inputRadiusClass: 'rounded-xl',
    cardShadowClass: 'shadow-xs hover:shadow-md',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[4/3]',
  },

  royal_navy: {
    id: 'royal_navy',
    nameAr: 'القصر الكحلي والذهب',
    shortNameAr: 'كحلي',
    englishSignature: 'Maison Royale',
    architectureTagAr: 'إطار ملكي متمركز',
    taglineAr: 'فخامة كلاسيكية بعمق كحلي ملكي ولمسات ذهب عتيق راقية',
    bestForAr: 'المجوهرات، الهدايا الفاخرة، النحاسيات، والموردين الكبار',
    isDarkTheme: true,
    heroLayout: 'centered_maison',
    cardLayout: 'classic',
    categoryLayout: 'buttons',
    source: 'classic',
    craftCategory: 'مجوهرات وحُلي',
    architecture: 'dark-atelier',
    displayFont: 'Amiri',
    bodyFont: 'Cairo',
    cardStyle: 'elevated',
    headerStyle: 'centered',
    imageAspect: 'landscape',
    pageBg: '#080E1E',
    surfaceBg: '#101A33',
    softBg: '#172547',
    borderColor: '#293D6B',
    inkColor: '#F8F4EC',
    mutedColor: '#B5C2DC',
    accentBg: '#D4AF37',
    accentHover: '#E5C158',
    accentInk: '#0A1124',
    accentText: '#E8C967',
    heroBg: '#0E1730',
    heroBorder: '#C9A227',
    heroSubtleTint: 'rgba(212, 175, 55, 0.09)',
    priceColor: '#F3D77A',
    badgeBg: '#D4AF37',
    badgeInk: '#080E1E',
    cardRadiusClass: 'rounded-xl',
    buttonRadiusClass: 'rounded-lg',
    inputRadiusClass: 'rounded-lg',
    cardShadowClass: 'shadow-md hover:shadow-xl',
    heroAlignClass: 'text-center items-center',
    titleWeightClass: 'font-black tracking-wide',
    imageFrameClass: 'aspect-[4/3]',
  },

  emerald_linen: {
    id: 'emerald_linen',
    nameAr: 'الحديقة النباتية',
    shortNameAr: 'زمردي',
    englishSignature: 'Botanical Craft',
    architectureTagAr: 'انحناءات ناعمة هادئة',
    taglineAr: 'كتان طبيعي مريح مع أخضر زمردي نقي بروح المتاجر الإسكندنافية',
    bestForAr: 'الأخشاب، الشموع، الصابون الطبيعي، والمنسوجات العضوية',
    isDarkTheme: false,
    heroLayout: 'botanical_airy',
    cardLayout: 'classic',
    categoryLayout: 'circular_medallions',
    source: 'classic',
    craftCategory: 'عطور وشموع',
    architecture: 'workshop-craft',
    displayFont: 'Tajawal',
    bodyFont: 'Cairo',
    cardStyle: 'elevated',
    headerStyle: 'split',
    imageAspect: 'landscape',
    pageBg: '#EEF4F0',
    surfaceBg: '#FFFFFF',
    softBg: '#E1ECE5',
    borderColor: '#C5DACD',
    inkColor: '#0C2119',
    mutedColor: '#426154',
    accentBg: '#065F46',
    accentHover: '#047857',
    accentInk: '#FFFFFF',
    accentText: '#065F46',
    heroBg: '#F7FBF8',
    heroBorder: '#B9D3C4',
    heroSubtleTint: 'rgba(6, 95, 70, 0.06)',
    priceColor: '#065F46',
    badgeBg: '#065F46',
    badgeInk: '#ECFDF5',
    cardRadiusClass: 'rounded-3xl',
    buttonRadiusClass: 'rounded-2xl',
    inputRadiusClass: 'rounded-2xl',
    cardShadowClass: 'shadow-xs hover:shadow-lg',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-extrabold',
    imageFrameClass: 'aspect-[4/3]',
  },

  rose_clay: {
    id: 'rose_clay',
    nameAr: 'الجاليري الأندلسي',
    shortNameAr: 'أندلسي',
    englishSignature: 'Terracotta Gallery',
    architectureTagAr: 'مجلة فنية بإطارات طويلة',
    taglineAr: 'أسلوب مجلات التصميم العالمية بحواف معمارية حادة وصور طولية فنية',
    bestForAr: 'الأزياء، الجلود الطبيعية، الحقائب، وديكور المنزل العصري',
    isDarkTheme: false,
    heroLayout: 'gallery_magazine',
    cardLayout: 'editorial_tall',
    categoryLayout: 'buttons',
    source: 'classic',
    craftCategory: 'فخار وخزف',
    architecture: 'lookbook-magazine',
    displayFont: 'Amiri',
    bodyFont: 'IBM Plex Sans Arabic',
    cardStyle: 'minimal',
    headerStyle: 'split',
    imageAspect: 'portrait',
    pageBg: '#F6ECE6',
    surfaceBg: '#FCF8F5',
    softBg: '#ECDDD5',
    borderColor: '#DBC4B8',
    inkColor: '#26140F',
    mutedColor: '#6D4C42',
    accentBg: '#9A3412',
    accentHover: '#7C2D12',
    accentInk: '#FFFFFF',
    accentText: '#9A3412',
    heroBg: '#FCF8F5',
    heroBorder: '#C9A798',
    heroSubtleTint: 'rgba(154, 52, 18, 0.06)',
    priceColor: '#26140F',
    badgeBg: '#26140F',
    badgeInk: '#FDE6D8',
    cardRadiusClass: 'rounded-md',
    buttonRadiusClass: 'rounded-none',
    inputRadiusClass: 'rounded-none',
    cardShadowClass: 'shadow-none hover:shadow-md',
    heroAlignClass: 'text-right items-start',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[3/4]',
  },

  midnight_gallery: {
    id: 'midnight_gallery',
    nameAr: 'الجاليري الأسود الفاخر',
    shortNameAr: 'ليلي',
    englishSignature: 'Noir Studio',
    architectureTagAr: 'إضاءة متحفية داكنة',
    taglineAr: 'خلفية سوداء متحفية تسلط الضوء بالكامل على تفاصيل وألوان منتجاتك',
    bestForAr: 'الريزن، اللوحات الفنية، التحف، الإضاءة، والمنتجات عالية القيمة',
    isDarkTheme: true,
    heroLayout: 'noir_spotlight',
    cardLayout: 'editorial_tall',
    categoryLayout: 'floating_glass',
    source: 'classic',
    craftCategory: 'تحف ومقتنيات فنية',
    architecture: 'dark-atelier',
    displayFont: 'Playfair Display',
    bodyFont: 'Cairo',
    cardStyle: 'elevated',
    headerStyle: 'centered',
    imageAspect: 'landscape',
    pageBg: '#09090B',
    surfaceBg: '#131317',
    softBg: '#1C1C22',
    borderColor: '#2B2B33',
    inkColor: '#FAFAFA',
    mutedColor: '#A1A1AA',
    accentBg: '#F59E0B',
    accentHover: '#D97706',
    accentInk: '#09090B',
    accentText: '#FBBF24',
    heroBg: '#111115',
    heroBorder: '#32323C',
    heroSubtleTint: 'rgba(245, 158, 11, 0.08)',
    priceColor: '#FAFAFA',
    badgeBg: '#F59E0B',
    badgeInk: '#09090B',
    cardRadiusClass: 'rounded-lg',
    buttonRadiusClass: 'rounded-lg',
    inputRadiusClass: 'rounded-lg',
    cardShadowClass: 'shadow-md hover:shadow-2xl',
    heroAlignClass: 'text-center items-center',
    titleWeightClass: 'font-black tracking-wide',
    imageFrameClass: 'aspect-[4/3]',
  },

  clean_alabaster: {
    id: 'clean_alabaster',
    nameAr: 'المينيمال السويسري',
    shortNameAr: 'سويسري',
    englishSignature: 'Swiss Minimal',
    architectureTagAr: 'شبكة سويسرية نقية',
    taglineAr: 'بياض معماري ناصع وتباين أسود حاد بأسلوب المتاجر العالمية الحديثة',
    bestForAr: 'كل الحرف العصرية، الكتالوجات الكثيفة، وموردي الخامات',
    isDarkTheme: false,
    heroLayout: 'swiss_minimal',
    cardLayout: 'classic',
    categoryLayout: 'buttons',
    source: 'classic',
    craftCategory: 'هدايا ومنتجات متعددة',
    architecture: 'minimal-grid',
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'IBM Plex Sans Arabic',
    cardStyle: 'minimal',
    headerStyle: 'centered',
    imageAspect: 'landscape',
    pageBg: '#FFFFFF',
    surfaceBg: '#F8F8FA',
    softBg: '#EFEFF2',
    borderColor: '#E2E2E7',
    inkColor: '#09090B',
    mutedColor: '#52525B',
    accentBg: '#09090B',
    accentHover: '#27272A',
    accentInk: '#FFFFFF',
    accentText: '#09090B',
    heroBg: '#FFFFFF',
    heroBorder: '#E2E2E7',
    heroSubtleTint: 'rgba(9, 9, 11, 0.03)',
    priceColor: '#09090B',
    badgeBg: '#09090B',
    badgeInk: '#FFFFFF',
    cardRadiusClass: 'rounded-2xl',
    buttonRadiusClass: 'rounded-xl',
    inputRadiusClass: 'rounded-xl',
    cardShadowClass: 'shadow-none hover:shadow-md',
    heroAlignClass: 'text-center items-center',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: 'aspect-[4/3]',
  },
};

// ============================================================================
// 2. ADAPT ALL 64 TYGOS EGY-CRAFT-STORE THEMES INTO StorefrontThemeSpec
// ============================================================================
function mapTygosArchitecture(arch: TygosLayoutArchitecture, isDark: boolean): {
  heroLayout: StorefrontHeroLayout;
  cardLayout: StorefrontCardLayout;
  categoryLayout: StorefrontCategoryLayout;
} {
  switch (arch) {
    case 'bento-showcase':
      return { heroLayout: 'bento_mosaic', cardLayout: 'bento_featured', categoryLayout: 'floating_glass' };
    case 'dark-atelier':
      return { heroLayout: 'noir_spotlight', cardLayout: 'editorial_tall', categoryLayout: 'floating_glass' };
    case 'lookbook-magazine':
      return { heroLayout: 'gallery_magazine', cardLayout: 'editorial_tall', categoryLayout: 'buttons' };
    case 'heritage-souq':
      return { heroLayout: 'arch_crest', cardLayout: 'arch_dome', categoryLayout: 'circular_medallions' };
    case 'museum-strip':
      return { heroLayout: 'cinema_carousel', cardLayout: 'horizontal_split', categoryLayout: 'floating_glass' };
    case 'minimal-grid':
      return { heroLayout: 'swiss_minimal', cardLayout: 'classic', categoryLayout: 'buttons' };
    case 'gallery-masonry':
      return { heroLayout: 'gallery_magazine', cardLayout: 'editorial_tall', categoryLayout: 'circular_medallions' };
    case 'workshop-craft':
      return { heroLayout: 'botanical_airy', cardLayout: 'classic', categoryLayout: 'circular_medallions' };
    case 'modern-boutique':
      return { heroLayout: isDark ? 'centered_maison' : 'editorial_split', cardLayout: 'classic', categoryLayout: 'floating_glass' };
    case 'editorial-split':
    default:
      return { heroLayout: 'editorial_split', cardLayout: 'classic', categoryLayout: 'buttons' };
  }
}

function radiusPxToClass(px: number, isArch: boolean): string {
  if (isArch) return 'rounded-t-[96px] rounded-b-3xl';
  if (px <= 2) return 'rounded-none';
  if (px <= 6) return 'rounded-md';
  if (px <= 10) return 'rounded-xl';
  if (px <= 16) return 'rounded-2xl';
  return 'rounded-3xl';
}

function buttonRadiusPxToClass(px: number): string {
  if (px <= 2) return 'rounded-none';
  if (px <= 8) return 'rounded-lg';
  if (px <= 14) return 'rounded-xl';
  return 'rounded-full';
}

function cardStyleToShadow(style: RawThemeConfig['cardStyle'], isDark: boolean): string {
  if (style === 'minimal') return 'shadow-none hover:shadow-md';
  if (style === 'glass') return isDark ? 'shadow-lg hover:shadow-2xl backdrop-blur-md' : 'shadow-sm hover:shadow-xl backdrop-blur-md';
  if (style === 'elevated') return isDark ? 'shadow-lg hover:shadow-2xl' : 'shadow-sm hover:shadow-xl';
  return 'shadow-xs hover:shadow-md';
}

function aspectToFrameClass(aspect: RawThemeConfig['imageAspect']): string {
  if (aspect === 'portrait') return 'aspect-[4/5]';
  if (aspect === 'square') return 'aspect-square';
  return 'aspect-[4/3]';
}

function buildShortArabicName(nameAr: string): string {
  const words = nameAr.replace(/[—–\-]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return words.join(' ');
  return words.slice(0, 2).join(' ');
}

function convertTygosToThemeSpec(raw: RawThemeConfig): StorefrontThemeSpec {
  const isDark = Boolean(raw.isDark ?? isHexColorDark(raw.palette.canvas));
  const mapped = mapTygosArchitecture(raw.architecture, isDark);
  const archInfo = TYGOS_ARCHITECTURE_INFO[raw.architecture];
  const isArch = mapped.cardLayout === 'arch_dome';
  const accentHover = isDark
    ? adjustHexBrightness(raw.palette.accent, 0.14)
    : adjustHexBrightness(raw.palette.accent, -0.14);
  const accentText = isDark
    ? isHexColorDark(raw.palette.accent)
      ? adjustHexBrightness(raw.palette.accent, 0.45)
      : raw.palette.accent
    : isHexColorDark(raw.palette.accent)
      ? raw.palette.accent
      : adjustHexBrightness(raw.palette.accent, -0.25);

  const normalizedCardStyle: StorefrontThemeSpec['cardStyle'] =
    raw.cardStyle === 'elevated' || raw.cardStyle === 'shadow'
      ? 'elevated'
      : raw.cardStyle === 'glass'
      ? 'glass'
      : raw.cardStyle === 'minimal' || raw.cardStyle === 'flat'
      ? 'minimal'
      : raw.cardStyle === 'framed'
      ? 'polaroid'
      : 'bordered';

  const normalizedHeaderStyle: StorefrontThemeSpec['headerStyle'] =
    raw.headerStyle === 'centered'
      ? 'centered'
      : raw.headerStyle === 'minimal' || raw.headerStyle === 'transparent'
      ? 'minimal'
      : 'split';

  const normalizedImageAspect: StorefrontThemeSpec['imageAspect'] =
    raw.imageAspect === 'portrait' || raw.imageAspect === '3:4' || raw.imageAspect === '4:5'
      ? 'portrait'
      : raw.imageAspect === 'landscape' || raw.imageAspect === '4:3' || raw.imageAspect === '16:9'
      ? 'landscape'
      : 'square';

  return {
    id: raw.id,
    nameAr: raw.nameAr,
    shortNameAr: buildShortArabicName(raw.nameAr),
    englishSignature: raw.nameEn,
    architectureTagAr: archInfo?.label || 'تصميم تفاعلي احترافي',
    taglineAr: raw.description,
    bestForAr: raw.craftCategory,
    isDarkTheme: isDark,
    heroLayout: mapped.heroLayout,
    cardLayout: mapped.cardLayout,
    categoryLayout: mapped.categoryLayout,
    source: 'tygos',
    craftCategory: raw.craftCategory,
    architecture: raw.architecture,
    displayFont: raw.displayFont,
    bodyFont: raw.bodyFont,
    cardStyle: normalizedCardStyle,
    headerStyle: normalizedHeaderStyle,
    imageAspect: normalizedImageAspect,
    pageBg: raw.palette.canvas,
    surfaceBg: raw.palette.surface,
    softBg: raw.palette.surfaceAlt,
    borderColor: raw.palette.border,
    inkColor: raw.palette.text,
    mutedColor: raw.palette.mutedText,
    accentBg: raw.palette.accent,
    accentHover,
    accentInk: raw.palette.accentText || getReadableOnColor(raw.palette.accent),
    accentText,
    heroBg: raw.palette.surface,
    heroBorder: raw.palette.border,
    heroSubtleTint: hexToRgba(raw.palette.accent, isDark ? 0.11 : 0.07),
    priceColor: isDark ? accentText : raw.palette.text,
    badgeBg: raw.palette.accent,
    badgeInk: raw.palette.accentText || getReadableOnColor(raw.palette.accent),
    cardRadiusClass: radiusPxToClass(raw.cardRadius, isArch),
    buttonRadiusClass: buttonRadiusPxToClass(raw.buttonRadius),
    inputRadiusClass: buttonRadiusPxToClass(Math.min(raw.buttonRadius, 14)),
    cardShadowClass: cardStyleToShadow(raw.cardStyle, isDark),
    heroAlignClass:
      raw.headerStyle === 'centered' || mapped.heroLayout === 'arch_crest'
        ? 'text-center items-center'
        : 'text-right items-start',
    titleWeightClass: 'font-black tracking-tight',
    imageFrameClass: aspectToFrameClass(raw.imageAspect),
  };
}

export const TYGOS_STOREFRONT_THEME_LIST: StorefrontThemeSpec[] =
  TYGOS_64_RAW_THEMES.map(convertTygosToThemeSpec);

export const CLASSIC_STOREFRONT_THEME_LIST: StorefrontThemeSpec[] = [
  CLASSIC_STOREFRONT_THEMES.arch_boutique,
  CLASSIC_STOREFRONT_THEMES.bento_studio,
  CLASSIC_STOREFRONT_THEMES.cinema_lookbook,
  CLASSIC_STOREFRONT_THEMES.pop_atelier,
  CLASSIC_STOREFRONT_THEMES.shams_sand,
  CLASSIC_STOREFRONT_THEMES.royal_navy,
  CLASSIC_STOREFRONT_THEMES.emerald_linen,
  CLASSIC_STOREFRONT_THEMES.rose_clay,
  CLASSIC_STOREFRONT_THEMES.midnight_gallery,
  CLASSIC_STOREFRONT_THEMES.clean_alabaster,
];

// Unified registry of ALL 74 Storefront Themes (10 Classic + 64 Tygos)
export const WORLD_STOREFRONT_THEME_LIST: StorefrontThemeSpec[] = [
  ...CLASSIC_STOREFRONT_THEME_LIST,
  ...TYGOS_STOREFRONT_THEME_LIST,
];

export const WORLD_STOREFRONT_THEMES_LIST = WORLD_STOREFRONT_THEME_LIST;

export const WORLD_STOREFRONT_THEMES: Record<string, StorefrontThemeSpec> =
  WORLD_STOREFRONT_THEME_LIST.reduce((acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  }, {} as Record<string, StorefrontThemeSpec>);

export const UNIFIED_THEME_CATEGORIES: string[] = [
  'الكل',
  ...Array.from(new Set(WORLD_STOREFRONT_THEME_LIST.map((t) => t.craftCategory))),
];

const LEGACY_THEME_MAP: Record<string, StorefrontThemeId> = {
  warm_atelier: 'shams_sand',
  deep_navy: 'royal_navy',
  emerald_craft: 'emerald_linen',
  minimal_stone: 'clean_alabaster',
};

export function normalizeStorefrontThemeId(rawId?: string | null): StorefrontThemeId {
  if (!rawId) return 'shams_sand';
  if (rawId in WORLD_STOREFRONT_THEMES) return rawId as StorefrontThemeId;
  if (rawId in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[rawId];
  return 'shams_sand';
}

export function applyStoreThemeOverrides(
  base: StorefrontThemeSpec,
  overrides?: StoreThemeOverrides | null
): StorefrontThemeSpec {
  if (!overrides || typeof overrides !== 'object') return base;

  let next: StorefrontThemeSpec = { ...base };

  // Mode override (Light / Dark) while preserving Accent identity
  if (overrides.mode === 'dark' && !next.isDarkTheme) {
    next = {
      ...next,
      isDarkTheme: true,
      pageBg: '#101216',
      surfaceBg: '#181B22',
      softBg: '#222631',
      borderColor: '#2E3443',
      inkColor: '#F4F4F5',
      mutedColor: '#A1A1AA',
      heroBg: '#161920',
      heroBorder: '#2E3443',
      priceColor: adjustHexBrightness(next.accentBg, 0.25),
    };
  } else if (overrides.mode === 'light' && next.isDarkTheme) {
    next = {
      ...next,
      isDarkTheme: false,
      pageBg: '#FAF8F4',
      surfaceBg: '#FFFFFF',
      softBg: '#F1EDE6',
      borderColor: '#DFD9CE',
      inkColor: '#18181B',
      mutedColor: '#52525B',
      heroBg: '#FFFFFF',
      heroBorder: '#DFD9CE',
      priceColor: '#18181B',
    };
  }

  if (overrides.pageBg) {
    next.pageBg = overrides.pageBg;
    next.isDarkTheme = isHexColorDark(overrides.pageBg);
    if (!overrides.softBg) {
      next.softBg = next.isDarkTheme
        ? adjustHexBrightness(overrides.pageBg, 0.1)
        : adjustHexBrightness(overrides.pageBg, -0.05);
    }
  }
  if (overrides.surfaceBg) {
    next.surfaceBg = overrides.surfaceBg;
    next.heroBg = overrides.surfaceBg;
  }
  if (overrides.softBg) {
    next.softBg = overrides.softBg;
  }
  if (overrides.borderColor) {
    next.borderColor = overrides.borderColor;
    next.heroBorder = overrides.borderColor;
  }
  if (overrides.inkColor) {
    next.inkColor = overrides.inkColor;
    if (!next.isDarkTheme) next.priceColor = overrides.inkColor;
  }
  if (overrides.mutedColor) {
    next.mutedColor = overrides.mutedColor;
  }
  if (overrides.accentBg) {
    next.accentBg = overrides.accentBg;
    next.accentHover = next.isDarkTheme
      ? adjustHexBrightness(overrides.accentBg, 0.14)
      : adjustHexBrightness(overrides.accentBg, -0.14);
    next.accentText = overrides.accentBg;
    next.badgeBg = overrides.accentBg;
    next.heroSubtleTint = hexToRgba(overrides.accentBg, next.isDarkTheme ? 0.12 : 0.07);
    if (!overrides.accentInk) {
      const readable = getReadableOnColor(overrides.accentBg);
      next.accentInk = readable;
      next.badgeInk = readable;
    }
    if (next.isDarkTheme) {
      next.priceColor = isHexColorDark(overrides.accentBg)
        ? adjustHexBrightness(overrides.accentBg, 0.45)
        : overrides.accentBg;
    }
  }
  if (overrides.accentInk) {
    next.accentInk = overrides.accentInk;
    next.badgeInk = overrides.accentInk;
  }
  if (overrides.displayFont) next.displayFont = overrides.displayFont;
  if (overrides.bodyFont) next.bodyFont = overrides.bodyFont;
  if (overrides.enDisplayFont) next.enDisplayFont = overrides.enDisplayFont;
  if (overrides.enBodyFont) next.enBodyFont = overrides.enBodyFont;
  if (typeof overrides.headingWeight === 'number') next.headingWeight = overrides.headingWeight;
  if (typeof overrides.bodyWeight === 'number') next.bodyWeight = overrides.bodyWeight;
  if (typeof overrides.headingScale === 'number') next.headingScale = overrides.headingScale;
  if (typeof overrides.bodyScale === 'number') next.bodyScale = overrides.bodyScale;
  if (overrides.motionMode) next.motionMode = overrides.motionMode;
  if (typeof overrides.tilt3D === 'boolean') next.tilt3D = overrides.tilt3D;
  if (typeof overrides.shineEffect === 'boolean') next.shineEffect = overrides.shineEffect;
  if (overrides.backdropImageUrl !== undefined) next.backdropImageUrl = overrides.backdropImageUrl;
  if (typeof overrides.backdropOpacity === 'number') next.backdropOpacity = overrides.backdropOpacity;
  if (typeof overrides.backdropScrimOpacity === 'number') next.backdropScrimOpacity = overrides.backdropScrimOpacity;
  if (typeof overrides.backdropBlur === 'number') next.backdropBlur = overrides.backdropBlur;
  if (overrides.welcomeOfferPopup) next.welcomeOfferPopup = overrides.welcomeOfferPopup;
  if (overrides.heroLayout) next.heroLayout = overrides.heroLayout;
  if (overrides.cardLayout) next.cardLayout = overrides.cardLayout;
  if (overrides.categoryLayout) next.categoryLayout = overrides.categoryLayout;

  if (overrides.cardRadius) {
    const rMap: Record<NonNullable<StoreThemeOverrides['cardRadius']>, string> = {
      none: 'rounded-none',
      sm: 'rounded-md',
      md: 'rounded-xl',
      lg: 'rounded-2xl',
      xl: 'rounded-3xl',
      '2xl': 'rounded-[32px]',
      arch: 'rounded-t-[100px] rounded-b-3xl',
    };
    next.cardRadiusClass = rMap[overrides.cardRadius] || next.cardRadiusClass;
  }

  if (overrides.cardStyle) {
    next.cardStyle = overrides.cardStyle;
    if (overrides.cardStyle === 'polaroid') {
      next.cardShadowClass = 'shadow-[4px_4px_0px_#18181B] hover:shadow-[2px_2px_0px_#18181B]';
    } else if (overrides.cardStyle === 'minimal') {
      next.cardShadowClass = 'shadow-none hover:shadow-md';
    } else if (overrides.cardStyle === 'elevated') {
      next.cardShadowClass = 'shadow-md hover:shadow-2xl';
    } else if (overrides.cardStyle === 'glass') {
      next.cardShadowClass = 'shadow-sm hover:shadow-xl backdrop-blur-md';
    } else {
      next.cardShadowClass = 'shadow-xs hover:shadow-md';
    }
  }

  if (overrides.imageAspect) {
    next.imageAspect = overrides.imageAspect;
    next.imageFrameClass = aspectToFrameClass(overrides.imageAspect);
  }

  return next;
}

export function resolveStorefrontTheme(
  rawId?: string | null,
  overrides?: StoreThemeOverrides | null
): StorefrontThemeSpec {
  const base = WORLD_STOREFRONT_THEMES[normalizeStorefrontThemeId(rawId)];
  const resolved = applyStoreThemeOverrides(base, overrides);
  if (!resolved.defaultLayoutCols) {
    resolved.defaultLayoutCols =
      resolved.cardLayout === 'horizontal_split' || resolved.architecture === 'museum-strip'
        ? 1
        : resolved.architecture === 'gallery-masonry' || resolved.architecture === 'modern-boutique'
        ? 3
        : 2;
  }
  return resolved;
}
