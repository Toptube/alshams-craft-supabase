import type { StoreThemeOverrides } from './storefrontThemes';

export interface CuratedColorPalette {
  id: string;
  nameAr: string;
  nameEn: string;
  isDark: boolean;
  /** [bgMain, bgSecondary, accentSecondary, accentPrimary, textPrimary] */
  colors: [string, string, string, string, string];
  category: 'warm' | 'cool' | 'dark' | 'editorial' | 'botanical';
}

export interface LandingCustomColors {
  mode: 'light' | 'dark';
  pageBg: string;
  surfaceBg: string;
  softSurfaceBg: string;
  inkColor: string;
  mutedColor: string;
  accentBg: string;
  accentInk: string;
  accentText: string;
  borderColor: string;
}

export function normalizeHex(hex: string): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return (
      '#' +
      clean
        .split('')
        .map((c) => c + c)
        .join('')
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#' + clean.toUpperCase();
  }
  return '#18181B';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickAccessibleText(
  bgHex: string,
  lightOption = '#FFFFFF',
  darkOption = '#111111'
): string {
  return contrastRatio(bgHex, lightOption) >= contrastRatio(bgHex, darkOption)
    ? lightOption
    : darkOption;
}

/**
 * مكتبة منظومة الشمساوية — 50 لوحة ألوان عالمية متناسقة ومتاحة للجميع
 * الترتيب: [خلفية رئيسية، خلفية ثانوية، لون مساعد، اللون الأساسي، لون النصوص]
 */
export const CURATED_50_PALETTES: CuratedColorPalette[] = [
  { id: 'p01', nameAr: 'طمي دافئ وتيراكوتا', nameEn: 'Warm Terracotta', isDark: false, category: 'warm', colors: ['#FAF6F0', '#F0E6D8', '#E09F67', '#B85042', '#2C221E'] },
  { id: 'p02', nameAr: 'نسيم البحر المتوسط', nameEn: 'Mediterranean Sea', isDark: false, category: 'cool', colors: ['#F4F9F9', '#E3F0F2', '#76C7C0', '#1D5B79', '#132A3A'] },
  { id: 'p03', nameAr: 'ذهب الصحراء الملكي', nameEn: 'Royal Desert Gold', isDark: false, category: 'warm', colors: ['#FBF9F5', '#F2ECE1', '#D4AF37', '#8C6239', '#1F1A14'] },
  { id: 'p04', nameAr: 'زيتون وكتان طبيعي', nameEn: 'Olive & Linen', isDark: false, category: 'botanical', colors: ['#F7F8F3', '#EAECE2', '#A3B18A', '#588157', '#243022'] },
  { id: 'p05', nameAr: 'مخمل منتصف الليل', nameEn: 'Midnight Velvet', isDark: true, category: 'dark', colors: ['#121212', '#1E1E1E', '#BB86FC', '#03DAC6', '#F5F5F5'] },
  { id: 'p06', nameAr: 'وردي ناعم وصلصال', nameEn: 'Soft Blush & Clay', isDark: false, category: 'warm', colors: ['#FDF8F7', '#F6EAE8', '#E5989B', '#B5838D', '#3D2C2E'] },
  { id: 'p07', nameAr: 'أردواز اسكندنافي', nameEn: 'Nordic Slate', isDark: false, category: 'editorial', colors: ['#F8FAFC', '#E2E8F0', '#94A3B8', '#334155', '#0F172A'] },
  { id: 'p08', nameAr: 'زعفران ونيلي عميق', nameEn: 'Saffron & Indigo', isDark: false, category: 'warm', colors: ['#FAF8F5', '#EFECE6', '#F4A261', '#264653', '#1D2D35'] },
  { id: 'p09', nameAr: 'ضباب نباتي هادئ', nameEn: 'Botanical Mist', isDark: false, category: 'botanical', colors: ['#F2F7F4', '#E1ECE6', '#74C69D', '#2D6A4F', '#1B3B2B'] },
  { id: 'p10', nameAr: 'إسبريسو وكريمة', nameEn: 'Espresso & Cream', isDark: false, category: 'warm', colors: ['#F9F5F0', '#EDE4D8', '#B08968', '#7F5539', '#3B281E'] },
  { id: 'p11', nameAr: 'ماتشا كيوتو الهادئة', nameEn: 'Kyoto Matcha', isDark: false, category: 'botanical', colors: ['#F6F7F2', '#E8EBDF', '#95A78D', '#4F6D4A', '#232E21'] },
  { id: 'p12', nameAr: 'شعاب مرجانية دافئة', nameEn: 'Coral Reef', isDark: false, category: 'warm', colors: ['#FFF9F8', '#FCECE9', '#FF8FA3', '#E05A47', '#381D1A'] },
  { id: 'p13', nameAr: 'أوبسيديان ونحاس', nameEn: 'Obsidian & Copper', isDark: true, category: 'dark', colors: ['#141210', '#211D1A', '#E09F5A', '#C86D3B', '#F5EFE6'] },
  { id: 'p14', nameAr: 'خزامى بروفانس', nameEn: 'Provence Lavender', isDark: false, category: 'cool', colors: ['#F9F7FB', '#EFEBF5', '#B8A9C9', '#6247AA', '#261C42'] },
  { id: 'p15', nameAr: 'غروب الوادي الأحمر', nameEn: 'Canyon Sunset', isDark: false, category: 'warm', colors: ['#FCF6F2', '#F5E6DC', '#F28482', '#C8553D', '#331C17'] },
  { id: 'p16', nameAr: 'ثلج قطبي سماوي', nameEn: 'Arctic Ice', isDark: false, category: 'cool', colors: ['#F5FAFD', '#E4F1F8', '#64B5F6', '#1976D2', '#0D2B45'] },
  { id: 'p17', nameAr: 'عنبر وفحم ليلي', nameEn: 'Amber & Charcoal', isDark: true, category: 'dark', colors: ['#1A1A1A', '#262626', '#FBBF24', '#D97706', '#FAFAFA'] },
  { id: 'p18', nameAr: 'جاليري خشب الورد', nameEn: 'Rosewood Gallery', isDark: false, category: 'editorial', colors: ['#FAF5F6', '#F0E4E6', '#C97C86', '#8A3B46', '#2E1518'] },
  { id: 'p19', nameAr: 'حجر رملي مينيمال', nameEn: 'Sandstone Minimal', isDark: false, category: 'editorial', colors: ['#F7F5F2', '#EBE7E0', '#C2B8A3', '#7D7463', '#2B2823'] },
  { id: 'p20', nameAr: 'قصر الزمرد الليلي', nameEn: 'Emerald Palace', isDark: true, category: 'dark', colors: ['#0D1F1A', '#153028', '#D4AF37', '#10B981', '#ECFDF5'] },
  { id: 'p21', nameAr: 'أزرق إيجة الصافي', nameEn: 'Aegean Blue', isDark: false, category: 'cool', colors: ['#F4F8FB', '#E3EEF6', '#5C9EAD', '#2B59C3', '#15294B'] },
  { id: 'p22', nameAr: 'أوكر وظل ترابي', nameEn: 'Ochre & Umber', isDark: false, category: 'warm', colors: ['#FBF8F1', '#F2EAD9', '#DDA15E', '#BC6C25', '#283618'] },
  { id: 'p23', nameAr: 'برقوق ولؤلؤ فاخر', nameEn: 'Plum & Pearl', isDark: false, category: 'editorial', colors: ['#FAF7F9', '#F0E8EE', '#B56576', '#6D597A', '#2B2130'] },
  { id: 'p24', nameAr: 'واحة الفيروز', nameEn: 'Turquoise Oasis', isDark: false, category: 'cool', colors: ['#F2FAFA', '#E0F2F2', '#48CAE4', '#0096C7', '#023E8A'] },
  { id: 'p25', nameAr: 'حبر أحادي نقي', nameEn: 'Monochrome Ink', isDark: false, category: 'editorial', colors: ['#FFFFFF', '#F4F4F5', '#A1A1AA', '#18181B', '#09090B'] },
  { id: 'p26', nameAr: 'توابل مراكش', nameEn: 'Marrakech Spice', isDark: false, category: 'warm', colors: ['#FDF7F2', '#F7E9DE', '#E76F51', '#9B2226', '#370617'] },
  { id: 'p27', nameAr: 'مريمية وكافور', nameEn: 'Sage & Eucalyptus', isDark: false, category: 'botanical', colors: ['#F4F7F5', '#E4ECE7', '#84A98C', '#52796F', '#2F3E46'] },
  { id: 'p28', nameAr: 'ياقوت أزرق عميق', nameEn: 'Deep Sapphire', isDark: true, category: 'dark', colors: ['#0B132B', '#1C2541', '#5BC0BE', '#3A506B', '#F0F4F8'] },
  { id: 'p29', nameAr: 'عسل وشمع نحل', nameEn: 'Honey & Beeswax', isDark: false, category: 'warm', colors: ['#FFFDF7', '#FAF3E0', '#F4D35E', '#EE964B', '#2B2118'] },
  { id: 'p30', nameAr: 'تركواز وصدأ نحاسي', nameEn: 'Teal & Rust', isDark: false, category: 'editorial', colors: ['#F7F9F9', '#E8EFEF', '#E07A5F', '#3D405B', '#1D1E2C'] },
  { id: 'p31', nameAr: 'فحمي ونعناع مضيء', nameEn: 'Charcoal & Mint', isDark: true, category: 'dark', colors: ['#181C1B', '#222826', '#6EE7B7', '#10B981', '#F3F4F6'] },
  { id: 'p32', nameAr: 'سيبيا كلاسيكية', nameEn: 'Vintage Sepia', isDark: false, category: 'warm', colors: ['#F6F1E9', '#E8DFD1', '#B09B71', '#705C3D', '#2E2518'] },
  { id: 'p33', nameAr: 'ريش الطاووس', nameEn: 'Peacock Feather', isDark: false, category: 'cool', colors: ['#F2F8F9', '#E1EFF2', '#2A9D8F', '#264653', '#14262E'] },
  { id: 'p34', nameAr: 'عنابي ملكي وذهب', nameEn: 'Burgundy & Gold', isDark: true, category: 'dark', colors: ['#1C0E13', '#2B161E', '#E2B49A', '#9E1B32', '#FDF2F4'] },
  { id: 'p35', nameAr: 'مرمر وبرونز عتيق', nameEn: 'Alabaster & Bronze', isDark: false, category: 'editorial', colors: ['#FAF8F5', '#EFECE6', '#A98467', '#6C584C', '#2B231D'] },
  { id: 'p36', nameAr: 'زهر الربيع الناعم', nameEn: 'Spring Blossom', isDark: false, category: 'warm', colors: ['#FFF9FB', '#FCEEF3', '#F4ACB7', '#D8576C', '#3D1C22'] },
  { id: 'p37', nameAr: 'أزرق فيورد الهادئ', nameEn: 'Fjord Blue', isDark: false, category: 'cool', colors: ['#F3F7FA', '#E2ECF2', '#6C91BF', '#2E5077', '#162638'] },
  { id: 'p38', nameAr: 'قرفة وسكر بني', nameEn: 'Cinnamon & Sugar', isDark: false, category: 'warm', colors: ['#FBF7F4', '#F2E6DF', '#D4A373', '#9C6644', '#362216'] },
  { id: 'p39', nameAr: 'جاليري نيون حديث', nameEn: 'Neon Cyber Gallery', isDark: true, category: 'dark', colors: ['#0D0D12', '#16161F', '#00F5D4', '#F15BB5', '#FFFFFF'] },
  { id: 'p40', nameAr: 'كروم توسكانا', nameEn: 'Tuscan Vineyard', isDark: false, category: 'warm', colors: ['#F9F6F7', '#EFE8EA', '#A44A3F', '#582F0E', '#241306'] },
  { id: 'p41', nameAr: 'صباح ضبابي راقٍ', nameEn: 'Misty Morning', isDark: false, category: 'editorial', colors: ['#F6F8F9', '#E9EEF0', '#90A4AE', '#455A64', '#1C2529'] },
  { id: 'p42', nameAr: 'بابريكا وكريمة', nameEn: 'Paprika & Cream', isDark: false, category: 'warm', colors: ['#FCF9F5', '#F5EDE1', '#E26D5C', '#723D46', '#2B171A'] },
  { id: 'p43', nameAr: 'يشم أخضر وعاج', nameEn: 'Jade & Ivory', isDark: false, category: 'botanical', colors: ['#F7FAF8', '#E8F2EC', '#52B788', '#1B4332', '#0F261C'] },
  { id: 'p44', nameAr: 'جمشت ملكي داكن', nameEn: 'Royal Amethyst', isDark: true, category: 'dark', colors: ['#16111D', '#221A2E', '#C77DFF', '#7B2CBF', '#F8F5FC'] },
  { id: 'p45', nameAr: 'طوب شمسي دافئ', nameEn: 'Sunbaked Brick', isDark: false, category: 'warm', colors: ['#FAF5F2', '#F0E3DC', '#D66853', '#7D4E57', '#211522'] },
  { id: 'p46', nameAr: 'خشب ساحلي هادئ', nameEn: 'Coastal Driftwood', isDark: false, category: 'botanical', colors: ['#F7F6F2', '#EBE8E0', '#A5A58D', '#6B705C', '#282A22'] },
  { id: 'p47', nameAr: 'كوبالت وأصفر كناري', nameEn: 'Cobalt & Canary', isDark: false, category: 'cool', colors: ['#F5F8FF', '#E6EEFF', '#FACC15', '#1D4ED8', '#111827'] },
  { id: 'p48', nameAr: 'ليل مخملي نيلي', nameEn: 'Velvet Night', isDark: true, category: 'dark', colors: ['#101014', '#1A1A22', '#818CF8', '#4F46E5', '#F9FAFB'] },
  { id: 'p49', nameAr: 'تين وعسل فاخر', nameEn: 'Fig & Honey', isDark: false, category: 'warm', colors: ['#FAF6F8', '#F0E6EB', '#E0A96D', '#5E304B', '#26131E'] },
  { id: 'p50', nameAr: 'مينيمال أبيض وأسود نقي', nameEn: 'Pure Minimalist', isDark: false, category: 'editorial', colors: ['#FFFFFF', '#F9FAFB', '#9CA3AF', '#111827', '#000000'] },
];

export function paletteToStoreThemeOverrides(
  palette: CuratedColorPalette
): Partial<StoreThemeOverrides> {
  const [bgMain, bgSecondary, , accentPrimary, textPrimary] = palette.colors;
  const isDark = relativeLuminance(bgMain) < 0.25;
  const surfaceBg = isDark ? bgSecondary : '#FFFFFF';
  const softBg = isDark ? mixHex(bgSecondary, '#FFFFFF', 0.06) : bgSecondary;
  const mutedColor = mixHex(textPrimary, bgMain, 0.34);
  const borderColor = mixHex(textPrimary, bgMain, isDark ? 0.8 : 0.84);
  const accentInk = pickAccessibleText(accentPrimary, '#FFFFFF', '#111111');

  return {
    mode: isDark ? 'dark' : 'light',
    pageBg: bgMain,
    surfaceBg,
    softBg,
    borderColor,
    inkColor: textPrimary,
    mutedColor,
    accentBg: accentPrimary,
    accentInk,
  };
}

export function paletteToLandingCustomColors(
  palette: CuratedColorPalette
): LandingCustomColors {
  const [bgMain, bgSecondary, accentSecondary, accentPrimary, textPrimary] = palette.colors;
  const isDark = relativeLuminance(bgMain) < 0.25;
  const surfaceBg = isDark ? bgSecondary : '#FFFFFF';
  const softSurfaceBg = isDark ? mixHex(bgSecondary, '#FFFFFF', 0.06) : bgSecondary;
  const mutedColor = mixHex(textPrimary, bgMain, 0.34);
  const borderColor = mixHex(textPrimary, bgMain, isDark ? 0.8 : 0.84);
  const accentInk = pickAccessibleText(accentPrimary, '#FFFFFF', '#111111');
  const accentText =
    contrastRatio(bgMain, accentPrimary) >= 3.2
      ? accentPrimary
      : contrastRatio(bgMain, accentSecondary) >= 3.2
      ? accentSecondary
      : isDark
      ? '#FBBF24'
      : '#C2410C';

  return {
    mode: isDark ? 'dark' : 'light',
    pageBg: bgMain,
    surfaceBg,
    softSurfaceBg,
    inkColor: textPrimary,
    mutedColor,
    accentBg: accentPrimary,
    accentInk,
    accentText,
    borderColor,
  };
}
