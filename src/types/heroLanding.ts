export type HeroVerticalAlign = 'top' | 'center' | 'bottom';
export type HeroHorizontalAlign = 'right' | 'center' | 'left';
export type HeroButtonAction = 'scroll_catalog' | 'whatsapp' | 'url';
export type HeroButtonVariant = 'primary' | 'glass' | 'outline';

export interface HeroCustomButton {
  id: string;
  label: string;
  action: HeroButtonAction;
  url?: string;
  variant?: HeroButtonVariant;
}

export interface HeroLandingLayoutSettings {
  /** Show or hide the background photo while keeping hero text/buttons */
  heroImageVisible?: boolean;
  /** Exact continuous opacity from 0 (0%) to 1 (100%) */
  heroImageOpacity?: number;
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
