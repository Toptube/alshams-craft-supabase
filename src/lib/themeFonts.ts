// On-demand Google Fonts loader for all 74 Al-Shamsawiyah + Tygos storefront themes.
// Avoids blocking initial page boot while ensuring authentic Arabic & editorial typography
// loads automatically whenever a storefront, market, or Theme Store / Studio opens.

const LOADED_FLAG_ID = 'alshams-tygos-theme-fonts-v1';

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=Almarai:wght@400;700;800',
    'family=Amiri:wght@400;700',
    'family=Changa:wght@400;500;600;700',
    'family=Cormorant+Garamond:wght@500;600;700',
    'family=DM+Sans:wght@400;500;700',
    'family=Fraunces:opsz,wght@9..144,500;9..144,700',
    'family=Outfit:wght@400;500;600;700',
    'family=Playfair+Display:wght@500;600;700',
    'family=Plus+Jakarta+Sans:wght@400;500;600;700',
    'family=Readex+Pro:wght@400;500;600;700',
    'family=Reem+Kufi:wght@500;600;700',
    'family=Tajawal:wght@400;500;700;800',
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

export function buildThemeFontFamily(primaryFont?: string, fallbackFont?: string): string {
  const parts: string[] = [];
  if (primaryFont && primaryFont.trim()) {
    parts.push(`'${primaryFont.trim()}'`);
  }
  if (fallbackFont && fallbackFont.trim() && fallbackFont.trim() !== primaryFont?.trim()) {
    parts.push(`'${fallbackFont.trim()}'`);
  }
  parts.push("'Cairo'", "'IBM Plex Sans Arabic'", 'system-ui', 'sans-serif');
  return parts.join(', ');
}
