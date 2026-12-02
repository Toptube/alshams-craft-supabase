// On-demand Google Fonts loader & bilingual Arabic + English typography registry
// Available universally across Storefronts, Markets, Landing Page, and Personal Profiles.

const LOADED_FLAG_ID = 'alshams-universal-typography-fonts-v2';

export interface FontOptionSpec {
  id: string;
  labelAr: string;
  labelEn: string;
  styleAr: string;
  lang: 'ar' | 'en';
}

export interface TypographyPersonaSpec {
  id: string;
  nameAr: string;
  nameEn: string;
  useCaseAr: string;
  arHeading: string;
  arBody: string;
  enHeading: string;
  enBody: string;
  sampleAr: string;
  sampleEn: string;
}

export const ARABIC_FONT_OPTIONS: FontOptionSpec[] = [
  { id: 'Cairo', labelAr: 'القاهرة (Cairo)', labelEn: 'Cairo', styleAr: 'عصري متوازن وواضح', lang: 'ar' },
  { id: 'Tajawal', labelAr: 'تجوّل (Tajawal)', labelEn: 'Tajawal', styleAr: 'ناعم ومريح للقراءة', lang: 'ar' },
  { id: 'Alexandria', labelAr: 'الإسكندرية (Alexandria)', labelEn: 'Alexandria', styleAr: 'هندسي معاصر راقٍ', lang: 'ar' },
  { id: 'Amiri', labelAr: 'أميري (Amiri)', labelEn: 'Amiri', styleAr: 'كلاسيكي فاخر للتراث والفخامة', lang: 'ar' },
  { id: 'Aref Ruqaa', labelAr: 'عارف رقعة (Aref Ruqaa)', labelEn: 'Aref Ruqaa', styleAr: 'خط رقعة يدوي فني دافئ', lang: 'ar' },
  { id: 'IBM Plex Sans Arabic', labelAr: 'آي بي إم عربي (IBM Plex)', labelEn: 'IBM Plex Sans Arabic', styleAr: 'احترافي حاد للأنظمة والأعمال', lang: 'ar' },
  { id: 'Readex Pro', labelAr: 'ريدكس برو (Readex Pro)', labelEn: 'Readex Pro', styleAr: 'نظيف وهندسي للتصميم الحديث', lang: 'ar' },
  { id: 'Changa', labelAr: 'شانجا (Changa)', labelEn: 'Changa', styleAr: 'قوي وجريء للعناوين البارزة', lang: 'ar' },
  { id: 'Lemonada', labelAr: 'ليمونادة (Lemonada)', labelEn: 'Lemonada', styleAr: 'إبداعي شبابي وحيوي', lang: 'ar' },
  { id: 'Noto Kufi Arabic', labelAr: 'نوتو كوفي (Noto Kufi)', labelEn: 'Noto Kufi Arabic', styleAr: 'كوفي هندسي للعلامات الفاخرة', lang: 'ar' },
  { id: 'Noto Naskh Arabic', labelAr: 'نوتو نسخ (Noto Naskh)', labelEn: 'Noto Naskh Arabic', styleAr: 'نسخ تحريري أصيل', lang: 'ar' },
  { id: 'Almarai', labelAr: 'المراعي (Almarai)', labelEn: 'Almarai', styleAr: 'سريع وخفيف للمتاجر', lang: 'ar' },
  { id: 'Reem Kufi', labelAr: 'ريم كوفي (Reem Kufi)', labelEn: 'Reem Kufi', styleAr: 'كوفي فني زخرفي أنيق', lang: 'ar' },
];

export const ENGLISH_FONT_OPTIONS: FontOptionSpec[] = [
  { id: 'Plus Jakarta Sans', labelAr: 'Plus Jakarta Sans', labelEn: 'Plus Jakarta Sans', styleAr: 'Modern Geometric', lang: 'en' },
  { id: 'Playfair Display', labelAr: 'Playfair Display', labelEn: 'Playfair Display', styleAr: 'Luxury Editorial Serif', lang: 'en' },
  { id: 'Cormorant Garamond', labelAr: 'Cormorant Garamond', labelEn: 'Cormorant Garamond', styleAr: 'Fine Heritage Serif', lang: 'en' },
  { id: 'Outfit', labelAr: 'Outfit', labelEn: 'Outfit', styleAr: 'Clean Minimal Sans', lang: 'en' },
  { id: 'DM Sans', labelAr: 'DM Sans', labelEn: 'DM Sans', styleAr: 'Crisp Readable Body', lang: 'en' },
  { id: 'Syne', labelAr: 'Syne', labelEn: 'Syne', styleAr: 'Bold Artistic Display', lang: 'en' },
  { id: 'IBM Plex Sans', labelAr: 'IBM Plex Sans', labelEn: 'IBM Plex Sans', styleAr: 'Corporate Architectural', lang: 'en' },
  { id: 'Caveat', labelAr: 'Caveat', labelEn: 'Caveat', styleAr: 'Handwritten Artisan', lang: 'en' },
  { id: 'Fraunces', labelAr: 'Fraunces', labelEn: 'Fraunces', styleAr: 'Warm Soft Serif', lang: 'en' },
  { id: 'JetBrains Mono', labelAr: 'JetBrains Mono', labelEn: 'JetBrains Mono', styleAr: 'Technical Monospace', lang: 'en' },
];

export const FONT_WEIGHT_OPTIONS: Array<{ value: number; labelAr: string }> = [
  { value: 300, labelAr: 'خفيف (300)' },
  { value: 400, labelAr: 'عادي (400)' },
  { value: 500, labelAr: 'متوسط (500)' },
  { value: 600, labelAr: 'شبه عريض (600)' },
  { value: 700, labelAr: 'عريض (700)' },
  { value: 800, labelAr: 'فائق السماكة (800)' },
];

export const TYPOGRAPHY_PERSONAS: TypographyPersonaSpec[] = [
  {
    id: 'heritage',
    nameAr: 'الأصالة والتراث المصري',
    nameEn: 'Egyptian Heritage',
    useCaseAr: 'للنحاس، السجاد، التحف، والخط العربي',
    arHeading: 'Amiri',
    arBody: 'IBM Plex Sans Arabic',
    enHeading: 'Cormorant Garamond',
    enBody: 'IBM Plex Sans',
    sampleAr: 'حِرفة تروي حكاية المكان والزمان',
    sampleEn: 'Craftsmanship shaped by heritage',
  },
  {
    id: 'luxury',
    nameAr: 'الفخامة العالمية',
    nameEn: 'Global Luxury',
    useCaseAr: 'للمعارض الفنية، اللوحات، والمجوهرات',
    arHeading: 'Amiri',
    arBody: 'Alexandria',
    enHeading: 'Playfair Display',
    enBody: 'Plus Jakarta Sans',
    sampleAr: 'مقتنيات استثنائية بذوق رفيع',
    sampleEn: 'Curated editions of timeless poise',
  },
  {
    id: 'modern',
    nameAr: 'الحداثة والعصرية',
    nameEn: 'Modern Architectural',
    useCaseAr: 'للديكور المودرن، الأثاث، والمنتجات الجلدية',
    arHeading: 'Readex Pro',
    arBody: 'IBM Plex Sans Arabic',
    enHeading: 'Plus Jakarta Sans',
    enBody: 'DM Sans',
    sampleAr: 'خطوط هندسية متزنة للحياة المعاصرة',
    sampleEn: 'Balanced geometry for modern living',
  },
  {
    id: 'handmade',
    nameAr: 'الفن اليدوي الحر',
    nameEn: 'Artisan Handmade',
    useCaseAr: 'للخزف، الفخار، الهدايا، والأعمال اليدوية الدافئة',
    arHeading: 'Aref Ruqaa',
    arBody: 'Cairo',
    enHeading: 'Caveat',
    enBody: 'DM Sans',
    sampleAr: 'لمسة دافئة مصنوعة باليد والشغف',
    sampleEn: 'Warmth formed slowly by hand',
  },
  {
    id: 'artistic',
    nameAr: 'الفن المعاصر الجريء',
    nameEn: 'Bold Contemporary',
    useCaseAr: 'للفنون التشكيلية، الجرافيك، والبراندات الشبابية',
    arHeading: 'Lemonada',
    arBody: 'Alexandria',
    enHeading: 'Syne',
    enBody: 'IBM Plex Sans',
    sampleAr: 'جرأة لونية وخطوط خارجة عن المألوف',
    sampleEn: 'Expressive typography with edge',
  },
  {
    id: 'editorial',
    nameAr: 'التحريري الصحفي',
    nameEn: 'Editorial Journal',
    useCaseAr: 'للمجلات الفنية، القصص المصورة، والاستوديوهات',
    arHeading: 'Cairo',
    arBody: 'Tajawal',
    enHeading: 'Playfair Display',
    enBody: 'DM Sans',
    sampleAr: 'سرد بصري واضح ومريح للعين',
    sampleEn: 'Clear editorial cadence and poise',
  },
  {
    id: 'minimal-tech',
    nameAr: 'التقني المعماري النقي',
    nameEn: 'Minimal Tech',
    useCaseAr: 'للشركات، المنصات، وموردي الخامات',
    arHeading: 'IBM Plex Sans Arabic',
    arBody: 'Alexandria',
    enHeading: 'Outfit',
    enBody: 'IBM Plex Sans',
    sampleAr: 'وضوح هندسي وسرعة قراءة فائقة',
    sampleEn: 'Clean clarity for scalable trade',
  },
  {
    id: 'gallery-classic',
    nameAr: 'كلاسيكية الجاليري الكوفي',
    nameEn: 'Gallery Classic',
    useCaseAr: 'للمعارض الكبرى، العطور، والمقتنيات النادرة',
    arHeading: 'Noto Kufi Arabic',
    arBody: 'Noto Naskh Arabic',
    enHeading: 'Fraunces',
    enBody: 'Plus Jakarta Sans',
    sampleAr: 'توازن كلاسيكي يليق بأرقى المعارض',
    sampleEn: 'Timeless elegance for curated galleries',
  },
];

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=Alexandria:wght@300;400;500;600;700;800',
    'family=Almarai:wght@400;700;800',
    'family=Amiri:wght@400;700',
    'family=Aref+Ruqaa:wght@400;700',
    'family=Cairo:wght@300;400;500;600;700;800',
    'family=Caveat:wght@500;600;700',
    'family=Changa:wght@400;500;600;700;800',
    'family=Cormorant+Garamond:wght@400;500;600;700',
    'family=DM+Sans:wght@400;500;600;700',
    'family=Fraunces:opsz,wght@9..144,500;9..144,700',
    'family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700',
    'family=IBM+Plex+Sans:wght@400;500;600;700',
    'family=JetBrains+Mono:wght@400;500;600;700',
    'family=Lemonada:wght@400;500;600;700',
    'family=Noto+Kufi+Arabic:wght@400;500;600;700;800',
    'family=Noto+Naskh+Arabic:wght@400;500;600;700',
    'family=Outfit:wght@400;500;600;700;800',
    'family=Playfair+Display:wght@500;600;700;800',
    'family=Plus+Jakarta+Sans:wght@400;500;600;700;800',
    'family=Readex+Pro:wght@400;500;600;700',
    'family=Reem+Kufi:wght@500;600;700',
    'family=Syne:wght@500;600;700;800',
    'family=Tajawal:wght@300;400;500;700;800',
  ].join('&') +
  '&display=swap';

export function ensureThemeFontsLoaded(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(LOADED_FLAG_ID)) return;

  const link = document.createElement('link');
  link.id = LOADED_FLAG_ID;
  link.rel = 'stylesheet';
  link.href = GOOGLE_FONTS_HREF;
  document.head.appendChild(link);
}

/**
 * Builds a bilingual CSS font-family stack where Latin characters render in the English font
 * and Arabic characters fall back seamlessly to the selected Arabic font.
 */
export function buildThemeFontFamily(
  arabicOrPrimaryFont?: string,
  englishOrSecondaryFont?: string
): string {
  const parts: string[] = [];
  const primary = (arabicOrPrimaryFont || '').trim();
  const secondary = (englishOrSecondaryFont || '').trim();

  const isPrimaryEn = ENGLISH_FONT_OPTIONS.some((f) => f.id === primary);
  const isSecondaryEn = ENGLISH_FONT_OPTIONS.some((f) => f.id === secondary);

  if (secondary && isSecondaryEn) {
    parts.push(`'${secondary}'`);
  }
  if (primary) {
    parts.push(`'${primary}'`);
  }
  if (secondary && !isSecondaryEn && secondary !== primary) {
    parts.push(`'${secondary}'`);
  }
  if (!isPrimaryEn && !parts.includes("'Cairo'")) {
    parts.push("'Cairo'");
  }
  parts.push("'IBM Plex Sans Arabic'", 'system-ui', 'sans-serif');
  return parts.join(', ');
}
