export type HeroVerticalAlign = 'top' | 'center' | 'bottom';
export type HeroHorizontalAlign = 'right' | 'center' | 'left';
export type HeroButtonAction = 'scroll_catalog' | 'whatsapp' | 'url';
export type HeroButtonVariant = 'primary' | 'glass' | 'outline';
export type HeroMediaMode = 'images' | 'gallery_slideshow' | 'youtube_video' | 'hidden';
export type HeroImageFitMode = 'cover' | 'fill';
export type HeroYoutubeOrientation = 'landscape' | 'shorts';

export interface HeroCustomButton {
  id: string;
  label: string;
  action: HeroButtonAction;
  url?: string;
  variant?: HeroButtonVariant;
}

export interface HeroLandingLayoutSettings {
  /** Hero presentation mode: dual/single images, rotating gallery slideshow, YouTube video, or completely hidden */
  heroMediaMode?: HeroMediaMode;
  /** Show or hide the background photo while keeping hero text/buttons */
  heroImageVisible?: boolean;
  /** Show or hide overlay text, titles, and buttons on the hero (false = pure media/video showcase) */
  heroShowTextAndButtons?: boolean;
  /** Exact continuous opacity from 0 (0%) to 1 (100%) */
  heroImageOpacity?: number;
  /** Focal point X/Y (0..100%) for drag-to-position framing on Computer and Mobile independently */
  heroDesktopFocalX?: number;
  heroDesktopFocalY?: number;
  heroMobileFocalX?: number;
  heroMobileFocalY?: number;
  /** Image fit mode: 'cover' (smart crop + drag focal point) or 'fill' (full stretch) */
  heroDesktopFit?: HeroImageFitMode;
  heroMobileFit?: HeroImageFitMode;
  /** Optional YouTube video URL (normal landscape or Shorts/Story portrait) */
  heroYoutubeUrl?: string;
  heroYoutubeOrientation?: HeroYoutubeOrientation;
  /** Vertical placement of hero copy & buttons */
  heroVerticalAlign?: HeroVerticalAlign;
  /** Horizontal alignment of hero copy & buttons */
  heroHorizontalAlign?: HeroHorizontalAlign;
  /** Fine vertical nudge in pixels (-60 to +60) */
  heroTextOffsetY?: number;
  /** Fine horizontal nudge in pixels (-60 to +60) */
  heroTextOffsetX?: number;
  /** Extra custom CTA buttons shown alongside primary CTA */
  heroExtraButtons?: HeroCustomButton[];
}

export function clampHeroOpacity(raw?: number | null, fallback = 0.85): number {
  if (raw === undefined || raw === null || !Number.isFinite(Number(raw))) {
    return fallback;
  }
  const num = Number(raw);
  // Normalize accidental 0..100 values to 0..1
  const normalized = num > 1 ? num / 100 : num;
  return Math.max(0, Math.min(1, Math.round(normalized * 100) / 100));
}

export function clampHeroOffset(raw?: number | null): number {
  if (raw === undefined || raw === null || !Number.isFinite(Number(raw))) return 0;
  return Math.max(-80, Math.min(80, Math.round(Number(raw))));
}

export function clampFocalPercent(raw?: number | null): number {
  if (raw === undefined || raw === null || !Number.isFinite(Number(raw))) return 50;
  return Math.max(0, Math.min(100, Math.round(Number(raw))));
}

export function parseYouTubeHeroUrl(
  raw?: string | null
): { videoId: string; isShorts: boolean } | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  const isShorts = /\/shorts\//i.test(input);
  const patterns = [
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/watch\?[^#]*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const rx of patterns) {
    const m = input.match(rx);
    if (m && m[1]) {
      return { videoId: m[1], isShorts };
    }
  }
  return null;
}
