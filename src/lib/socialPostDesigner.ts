// ==============================================================================
// محرك «صمّم لي بوست» — استوديو صقر التجاري لصناع وموردي منظومة الشمساوية
// يحوّل رابط أي منتج إلى بوست إعلاني احترافي (مربع 1:1 أو ستوري 9:16) مع QR وكابشن بيع مصري
// ==============================================================================

import React from 'react';
import { createRoot } from 'react-dom/client';
import { QRCodeCanvas } from 'qrcode.react';
import { buildProductLandingUrl } from './appRoutes';

export type SocialPostFormat = 'square' | 'story';
export type SocialPostQuality = 'hd' | 'medium';
export type SocialPostStyleVariant = 'luxury_warm' | 'royal_navy' | 'artisan_terracotta';

export interface SocialPostProductPayload {
  id: string;
  productName: string;
  craftName: string;
  price: number;
  originalPrice?: number;
  currencySymbol: string;
  description?: string;
  dimensionsText?: string;
  sizes?: string[];
  colors?: string[];
  imageUrl: string;
  brandName: string;
  brandLogo?: string;
  productUrl: string;
  storeSlug?: string;
  workshopPhone?: string;
  governorate?: string;
}

export interface PendingFalconPostDesignPayload {
  productUrl: string;
  product?: Partial<SocialPostProductPayload>;
  format?: SocialPostFormat;
  styleVariant?: SocialPostStyleVariant;
  autoRun?: boolean;
}

export const PENDING_FALCON_POST_STORAGE_KEY = 'alshams_pending_falcon_post_design';

/**
 * Dispatch a global handoff from Catalog / Storefront directly into Falcon AI Chat
 * so Falcon opens immediately and designs the commercial ad post for this product.
 */
export function dispatchDesignPostWithFalcon(payload: PendingFalconPostDesignPayload): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      PENDING_FALCON_POST_STORAGE_KEY,
      JSON.stringify({ ...payload, autoRun: payload.autoRun ?? true })
    );
  } catch {}
  window.dispatchEvent(
    new CustomEvent('alshams_open_view', {
      detail: { view: 'ai_agent' },
    })
  );
  window.dispatchEvent(
    new CustomEvent('alshams_falcon_design_post', {
      detail: { ...payload, autoRun: payload.autoRun ?? true },
    })
  );
}

/**
 * Extract a clean product ID from any Al-Shamsawiyah product URL, short link, or raw ID.
 */
export function extractProductIdFromInput(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';

  // Match /product/<id> or /p/<id> inside full URL or path or hash
  const pathMatch = trimmed.match(/\/(?:product|p)\/([^/?#\s]+)/i);
  if (pathMatch?.[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim();
    } catch {
      return pathMatch[1].trim();
    }
  }

  // Match ?product=<id> or ?productId=<id>
  const queryMatch = trimmed.match(/[?&](?:product|productId)=([^&#\s]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }

  // If user pasted a plain ID without spaces/slashes
  if (!/\s/.test(trimmed) && !trimmed.includes('://') && trimmed.length >= 3 && trimmed.length <= 120) {
    return trimmed;
  }

  return '';
}

function formatDimensionsSummary(rawDims: any, sizes?: string[]): string {
  if (typeof rawDims === 'string' && rawDims.trim()) return rawDims.trim();
  if (rawDims && typeof rawDims === 'object') {
    const w = Number(rawDims.width || rawDims.w || 0);
    const h = Number(rawDims.height || rawDims.h || 0);
    const d = Number(rawDims.depth || rawDims.length || rawDims.l || 0);
    const unit = String(rawDims.unit || 'سم');
    if (w > 0 && h > 0 && d > 0) return `${w}×${h}×${d} ${unit}`;
    if (w > 0 && h > 0) return `${w}×${h} ${unit}`;
    if (rawDims.label && String(rawDims.label).trim()) return String(rawDims.label).trim();
  }
  if (Array.isArray(sizes) && sizes.length > 0) {
    return sizes.slice(0, 3).join(' • ');
  }
  return '';
}

/**
 * Normalize a local catalog/storefront product record into SocialPostProductPayload.
 */
export function normalizeLocalProductToPostPayload(
  raw: any,
  profile?: any
): SocialPostProductPayload {
  const id = String(raw?.id || raw?.product_id || '').trim();
  const price = Number(
    raw?.storePrice ??
      raw?.store_price ??
      raw?.retailPrice ??
      raw?.retail_price ??
      raw?.price ??
      raw?.totalRetailPrice ??
      raw?.sellingPrice ??
      raw?.suggestedPrice ??
      0
  );
  const originalPriceRaw = Number(
    raw?.originalPrice ?? raw?.original_price ?? raw?.beforePrice ?? raw?.before_price ?? 0
  );
  const sizes: string[] = Array.isArray(raw?.availableSizes || raw?.available_sizes)
    ? (raw.availableSizes || raw.available_sizes).filter(Boolean).map(String)
    : Array.isArray(raw?.sizeVariants || raw?.size_variants)
    ? (raw.sizeVariants || raw.size_variants).map((v: any) => v?.label || v?.name).filter(Boolean)
    : [];
  const colors: string[] = Array.isArray(raw?.availableColors || raw?.available_colors)
    ? (raw.availableColors || raw.available_colors).filter(Boolean).map(String)
    : [];
  const gallery = Array.isArray(raw?.galleryUrls || raw?.gallery_urls || raw?.images)
    ? (raw.galleryUrls || raw.gallery_urls || raw.images)
    : [];
  const imageUrl = String(
    raw?.imageUrl || raw?.image_url || raw?.photo || gallery[0] || '/alshams_falcon_emblem.png'
  );
  const brandName = String(
    raw?.brandName ||
      raw?.workshopName ||
      raw?.workshop_name ||
      profile?.brandName ||
      profile?.brand_name ||
      profile?.artistName ||
      'ورشة الشمساوية'
  ).trim();
  const brandLogo = String(
    raw?.brandLogo ||
      raw?.workshopLogo ||
      profile?.logoUrl ||
      profile?.logo_url ||
      profile?.logoBase64 ||
      ''
  ).trim();
  const currencySymbol = String(
    raw?.currencySymbol || raw?.currency_symbol || profile?.currencySymbol || 'ج.م'
  );
  const productUrl =
    raw?.productUrl || (id ? buildProductLandingUrl(id) : window.location.origin);

  return {
    id,
    productName: String(raw?.productName || raw?.product_name || raw?.name || 'منتج حرفي مميز').trim(),
    craftName: String(
      raw?.craftName || raw?.craft_name || raw?.category || profile?.selectedCrafts?.[0] || 'مشغولات يدوية'
    ).trim(),
    price: Number.isFinite(price) && price > 0 ? price : 0,
    originalPrice:
      Number.isFinite(originalPriceRaw) && originalPriceRaw > price ? originalPriceRaw : undefined,
    currencySymbol,
    description: String(raw?.storeDescription || raw?.store_description || raw?.description || '').trim(),
    dimensionsText: formatDimensionsSummary(raw?.dimensions, sizes),
    sizes,
    colors,
    imageUrl,
    brandName,
    brandLogo: brandLogo && brandLogo !== '/alshams_falcon_emblem.png' ? brandLogo : undefined,
    productUrl,
    storeSlug: String(raw?.storeSlug || profile?.storeSlug || profile?.store_slug || '').trim(),
    workshopPhone: String(
      raw?.workshopPhone || profile?.phone || profile?.phoneNumber || profile?.phone_number || ''
    ).trim(),
    governorate: String(raw?.workshopGovernorate || profile?.governorate || '').trim(),
  };
}

/**
 * Resolve full product details from a pasted URL/ID by checking local workshop records first
 * and falling back to our live public API (/api/public/product/:id).
 */
export async function resolveProductForSocialPost(
  rawInput: string,
  localProducts: any[] = [],
  profile?: any,
  preloaded?: Partial<SocialPostProductPayload>
): Promise<{ ok: true; product: SocialPostProductPayload } | { ok: false; error: string }> {
  const productId = extractProductIdFromInput(rawInput) || String(preloaded?.id || '').trim();

  if (preloaded && preloaded.productName && preloaded.imageUrl) {
    const normalized = normalizeLocalProductToPostPayload(
      { ...preloaded, id: productId || preloaded.id || 'product' },
      profile
    );
    return { ok: true, product: normalized };
  }

  if (!productId) {
    return {
      ok: false,
      error:
        'الرابط ده مش واضح فيه رقم المنتج — انسخ رابط المنتج من الكتالوج أو متجرك (بيكون فيه /product/) والزقه هنا.',
    };
  }

  // 1) Instant match in local workshop catalog
  const localHit = localProducts.find(
    (p: any) =>
      String(p?.id || '') === productId ||
      String(p?.product_code || p?.productCode || '') === productId
  );
  if (localHit) {
    return {
      ok: true,
      product: normalizeLocalProductToPostPayload(localHit, profile),
    };
  }

  // 2) Fetch from live public product API (works on Cloudflare Edge & Express!)
  try {
    const res = await fetch(`/api/public/product/${encodeURIComponent(productId)}`);
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json?.product) {
      const p = json.product;
      return {
        ok: true,
        product: normalizeLocalProductToPostPayload(
          {
            ...p,
            productUrl: buildProductLandingUrl(String(p.id || productId)),
          },
          profile
        ),
      };
    }
  } catch {
    // Fall through to helpful message
  }

  return {
    ok: false,
    error:
      'ما لقيناش المنتج ده في المتجر العام حالياً. تأكد إن الرابط صحيح أو اختار منتجك مباشرة من القائمة السريعة تحت.',
  };
}

/**
 * Generate a crisp, genuinely scannable QR code dataURL using the installed qrcode.react component.
 */
async function renderScannableQrDataUrl(value: string, size = 240): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-9999px';
  host.style.top = '-9999px';
  host.style.width = `${size}px`;
  host.style.height = `${size}px`;
  host.style.pointerEvents = 'none';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(
      React.createElement(QRCodeCanvas, {
        value,
        size,
        level: 'M',
        bgColor: '#FFFFFF',
        fgColor: '#0C1427',
        marginSize: 1,
      })
    );
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const canvas = host.querySelector('canvas');
    if (canvas) {
      return canvas.toDataURL('image/png');
    }
    return null;
  } catch {
    return null;
  } finally {
    try {
      root.unmount();
    } catch {}
    try {
      document.body.removeChild(host);
    } catch {}
  }
}

function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = src;
  });
}

function wrapArabicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  // Truncate last line with ellipsis if still slightly wider
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && ctx.measureText(lines[lastIdx]).width > maxWidth) {
    let trimmed = lines[lastIdx];
    while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lastIdx] = `${trimmed}…`;
  }
  return lines;
}

const STYLE_PALETTES: Record<
  SocialPostStyleVariant,
  {
    bgTop: string;
    bgMid: string;
    bgBottom: string;
    accent: string;
    accentSoft: string;
    badgeBg: string;
    badgeText: string;
    titleColor: string;
    subtitleColor: string;
    cardBg: string;
    cardBorder: string;
    dockBg: string;
    dockText: string;
    dockSubText: string;
    frameBorder: string;
  }
> = {
  luxury_warm: {
    bgTop: '#FCF8F0',
    bgMid: '#F3E9D8',
    bgBottom: '#E6D6BE',
    accent: '#C2410C',
    accentSoft: 'rgba(194, 65, 12, 0.12)',
    badgeBg: '#EA580C',
    badgeText: '#FFFFFF',
    titleColor: '#0C1427',
    subtitleColor: '#475569',
    cardBg: 'rgba(255, 253, 248, 0.94)',
    cardBorder: 'rgba(180, 142, 92, 0.35)',
    dockBg: '#0C1427',
    dockText: '#FFFDF8',
    dockSubText: '#CBD5E1',
    frameBorder: 'rgba(217, 169, 98, 0.55)',
  },
  royal_navy: {
    bgTop: '#0B1325',
    bgMid: '#12203E',
    bgBottom: '#09101E',
    accent: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    badgeBg: '#F59E0B',
    badgeText: '#0C1427',
    titleColor: '#FFFDF8',
    subtitleColor: '#CBD5E1',
    cardBg: 'rgba(17, 29, 56, 0.88)',
    cardBorder: 'rgba(245, 158, 11, 0.35)',
    dockBg: 'rgba(255, 253, 248, 0.96)',
    dockText: '#0C1427',
    dockSubText: '#475569',
    frameBorder: 'rgba(245, 158, 11, 0.55)',
  },
  artisan_terracotta: {
    bgTop: '#2A1812',
    bgMid: '#432318',
    bgBottom: '#1F110C',
    accent: '#FB923C',
    accentSoft: 'rgba(251, 146, 60, 0.18)',
    badgeBg: '#EA580C',
    badgeText: '#FFFFFF',
    titleColor: '#FFF8F0',
    subtitleColor: '#FED7AA',
    cardBg: 'rgba(54, 28, 19, 0.88)',
    cardBorder: 'rgba(251, 146, 60, 0.38)',
    dockBg: '#FFFDF8',
    dockText: '#2A1812',
    dockSubText: '#6B4226',
    frameBorder: 'rgba(251, 146, 60, 0.55)',
  },
};

/**
 * Render an agency-grade Arabic RTL commercial ad poster (1:1 Square OR 9:16 Story)
 * combining the artisan's real product photo, optional AI backdrop, price/offer ribbon,
 * dimensions/specs, workshop logo, and scannable QR code pointing to /product/:id.
 */
export async function renderCommercialSocialPost(
  product: SocialPostProductPayload,
  options: {
    format: SocialPostFormat;
    quality?: SocialPostQuality;
    styleVariant?: SocialPostStyleVariant;
    aiBackdropUrl?: string | null;
  }
): Promise<string> {
  const format = options.format;
  const quality = options.quality || 'hd';
  const variant = options.styleVariant || 'luxury_warm';
  const pal = STYLE_PALETTES[variant];

  const W = format === 'story' ? 1080 : 1080;
  const H = format === 'story' ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');

  // Ensure webfonts are settled if available
  try {
    if ((document as any).fonts?.ready) {
      await Promise.race([(document as any).fonts.ready, new Promise((r) => setTimeout(r, 450))]);
    }
  } catch {}

  const fontStack = '"Cairo", "Tajawal", "Noto Sans Arabic", system-ui, -apple-system, sans-serif';

  // 1) Background Layer (Architectural gradient + optional subtle AI studio backdrop blend)
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, pal.bgTop);
  bgGrad.addColorStop(0.55, pal.bgMid);
  bgGrad.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  if (options.aiBackdropUrl) {
    try {
      const bgImg = await loadCanvasImage(options.aiBackdropUrl);
      ctx.save();
      ctx.globalAlpha = variant === 'luxury_warm' ? 0.34 : 0.24;
      const scale = Math.max(W / (bgImg.naturalWidth || W), H / (bgImg.naturalHeight || H));
      const dw = (bgImg.naturalWidth || W) * scale;
      const dh = (bgImg.naturalHeight || H) * scale;
      ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } catch {}
  }

  // Soft warm ambient spotlight behind the product stage
  const spotGrad = ctx.createRadialGradient(
    W * 0.5,
    format === 'story' ? H * 0.38 : H * 0.42,
    40,
    W * 0.5,
    format === 'story' ? H * 0.38 : H * 0.42,
    W * 0.62
  );
  spotGrad.addColorStop(0, variant === 'luxury_warm' ? 'rgba(255,255,255,0.75)' : 'rgba(245,158,11,0.16)');
  spotGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative architectural corner hairline frame
  ctx.save();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 34);
  ctx.stroke();
  ctx.restore();

  // 2) Top Brand Header (RTL: Logo + Workshop Name on right, Handmade badge on left)
  const headerY = format === 'story' ? 62 : 44;
  const headerPadX = 56;
  const logoSize = format === 'story' ? 86 : 70;

  // Draw Brand Logo (right side in RTL)
  const logoX = W - headerPadX - logoSize;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.14)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(logoX, headerY, logoSize, logoSize, 20);
  ctx.fill();
  ctx.restore();

  let drewBrandLogo = false;
  if (product.brandLogo) {
    try {
      const logoImg = await loadCanvasImage(product.brandLogo);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(logoX + 4, headerY + 4, logoSize - 8, logoSize - 8, 16);
      ctx.clip();
      ctx.drawImage(logoImg, logoX + 4, headerY + 4, logoSize - 8, logoSize - 8);
      ctx.restore();
      drewBrandLogo = true;
    } catch {}
  }
  if (!drewBrandLogo) {
    ctx.save();
    ctx.fillStyle = pal.accent;
    ctx.font = `900 ${Math.round(logoSize * 0.44)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (product.brandName || 'ش').trim().charAt(0);
    ctx.fillText(initial, logoX + logoSize / 2, headerY + logoSize / 2 + 2);
    ctx.restore();
  }

  // Brand name & craft subtitle next to logo (RTL right-aligned)
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.titleColor;
  ctx.font = `900 ${format === 'story' ? 34 : 28}px ${fontStack}`;
  ctx.fillText(product.brandName.slice(0, 32), logoX - 18, headerY + 6);

  ctx.fillStyle = pal.subtitleColor;
  ctx.font = `700 ${format === 'story' ? 23 : 19}px ${fontStack}`;
  ctx.fillText(product.craftName.slice(0, 34), logoX - 18, headerY + (format === 'story' ? 48 : 40));
  ctx.restore();

  // Top-left authentic badge
  const tagText = '✦ شغل يدوي أصلي';
  ctx.save();
  ctx.font = `800 ${format === 'story' ? 23 : 19}px ${fontStack}`;
  const tagW = ctx.measureText(tagText).width + 38;
  const tagH = format === 'story' ? 48 : 42;
  const tagY = headerY + (logoSize - tagH) / 2;
  ctx.fillStyle = pal.accentSoft;
  ctx.strokeStyle = pal.frameBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(headerPadX, tagY, tagW, tagH, 999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, headerPadX + tagW / 2, tagY + tagH / 2 + 1);
  ctx.restore();

  // 3) Centerpiece Product Stage
  const stageX = 56;
  const stageY = format === 'story' ? 190 : 138;
  const stageW = W - 112;
  const stageH = format === 'story' ? 980 : 560;

  // Stage container shadow & crisp frame
  ctx.save();
  ctx.shadowColor = 'rgba(12, 20, 39, 0.24)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 36);
  ctx.fill();
  ctx.restore();

  // Draw actual product photo cleanly inside stage (cover-contain smart fit so zero distortion)
  try {
    const prodSrc =
      product.imageUrl.startsWith('data:image/') || product.imageUrl.startsWith('blob:')
        ? product.imageUrl
        : product.id && /^https?:\/\//i.test(product.imageUrl)
        ? product.imageUrl
        : product.imageUrl;
    const prodImg = await loadCanvasImage(prodSrc);
    const iw = prodImg.naturalWidth || stageW;
    const ih = prodImg.naturalHeight || stageH;

    // Soft blurred background fill inside frame so non-square photos look gallery-rich with zero ugly white bars
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(stageX + 8, stageY + 8, stageW - 16, stageH - 16, 30);
    ctx.clip();

    const coverScale = Math.max((stageW - 16) / iw, (stageH - 16) / ih);
    ctx.save();
    ctx.filter = 'blur(22px) brightness(0.95)';
    ctx.globalAlpha = 0.35;
    ctx.drawImage(
      prodImg,
      stageX + 8 + (stageW - 16 - iw * coverScale) / 2,
      stageY + 8 + (stageH - 16 - ih * coverScale) / 2,
      iw * coverScale,
      ih * coverScale
    );
    ctx.restore();

    // Foreground sharp full product photo (100% preserved, never cropped!)
    const pad = 22;
    const containScale = Math.min((stageW - pad * 2) / iw, (stageH - pad * 2) / ih);
    const dw = iw * containScale;
    const dh = ih * containScale;
    const dx = stageX + (stageW - dw) / 2;
    const dy = stageY + (stageH - dh) / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, 20);
    ctx.clip();
    ctx.drawImage(prodImg, dx, dy, dw, dh);
    ctx.restore();

    ctx.restore();
  } catch {
    // Clean placeholder if product image couldn't load due to CORS
    ctx.save();
    ctx.fillStyle = '#F5EFE6';
    ctx.beginPath();
    ctx.roundRect(stageX + 8, stageY + 8, stageW - 16, stageH - 16, 30);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = `800 28px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(product.productName, stageX + stageW / 2, stageY + stageH / 2);
    ctx.restore();
  }

  // Gold hairline accent around stage
  ctx.save();
  ctx.strokeStyle = pal.frameBorder;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 36);
  ctx.stroke();
  ctx.restore();

  // 4) High-Impact Commercial Price & Offer Ribbon (floating cleanly on bottom-left of stage)
  if (product.price > 0) {
    const hasDiscount = Boolean(product.originalPrice && product.originalPrice > product.price);
    const discountPct = hasDiscount
      ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
      : 0;
    const priceLabel = `${product.price.toLocaleString('ar-EG')} ${product.currencySymbol}`;
    const oldPriceLabel = hasDiscount
      ? `${product.originalPrice!.toLocaleString('ar-EG')} ${product.currencySymbol}`
      : '';

    ctx.save();
    ctx.direction = 'rtl';
    ctx.font = `900 ${format === 'story' ? 48 : 40}px ${fontStack}`;
    const priceW = ctx.measureText(priceLabel).width;
    const ribbonW = Math.max(format === 'story' ? 280 : 230, priceW + 70);
    const ribbonH = hasDiscount ? (format === 'story' ? 128 : 106) : (format === 'story' ? 92 : 78);
    const ribbonX = stageX + 26;
    const ribbonY = stageY + stageH - ribbonH - 24;

    ctx.shadowColor = 'rgba(0,0,0,0.32)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = pal.badgeBg;
    ctx.beginPath();
    ctx.roundRect(ribbonX, ribbonY, ribbonW, ribbonH, 24);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const centerX = ribbonX + ribbonW / 2;

    if (hasDiscount) {
      // Offer tag + crossed out old price
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = `700 ${format === 'story' ? 24 : 20}px ${fontStack}`;
      const oldText = `بدلاً من ${oldPriceLabel}  (وفر ${discountPct}%)`;
      ctx.fillText(oldText, centerX, ribbonY + ribbonH * 0.28);

      ctx.fillStyle = pal.badgeText;
      ctx.font = `900 ${format === 'story' ? 46 : 38}px ${fontStack}`;
      ctx.fillText(priceLabel, centerX, ribbonY + ribbonH * 0.68);
    } else {
      ctx.fillStyle = pal.badgeText;
      ctx.font = `900 ${format === 'story' ? 46 : 38}px ${fontStack}`;
      ctx.fillText(priceLabel, centerX, ribbonY + ribbonH / 2 + 2);
    }
    ctx.restore();
  }

  // 5) Product Title & Specs Block (below stage)
  const infoStartY = stageY + stageH + (format === 'story' ? 46 : 26);
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.titleColor;
  const titleFontSize = format === 'story' ? 50 : 38;
  ctx.font = `900 ${titleFontSize}px ${fontStack}`;
  const titleLines = wrapArabicText(ctx, product.productName, W - 116, format === 'story' ? 2 : 1);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, W - 58, infoStartY + idx * (titleFontSize + 10));
  });

  // Specs / Dimensions / Short Description line
  const specParts: string[] = [];
  if (product.dimensionsText) specParts.push(`المقاس: ${product.dimensionsText}`);
  if (product.colors && product.colors.length > 0) {
    specParts.push(`الألوان: ${product.colors.slice(0, 3).join('، ')}`);
  }
  const descLine =
    specParts.length > 0
      ? specParts.join('  •  ')
      : (product.description || 'قطعة يدوية مميزة مصممة بعناية وجودة عالية متاحة الآن للطلب المباشر.');

  const specY = infoStartY + titleLines.length * (titleFontSize + 10) + (format === 'story' ? 14 : 6);
  ctx.fillStyle = pal.subtitleColor;
  const specFontSize = format === 'story' ? 28 : 22;
  ctx.font = `700 ${specFontSize}px ${fontStack}`;
  const specLines = wrapArabicText(ctx, descLine, W - 116, format === 'story' ? 3 : 1);
  specLines.forEach((line, idx) => {
    ctx.fillText(line, W - 58, specY + idx * (specFontSize + 10));
  });
  ctx.restore();

  // 6) Bottom Conversion Dock with Genuine Scannable QR Code!
  const dockH = format === 'story' ? 290 : 190;
  const dockY = H - dockH - 46;
  const dockX = 56;
  const dockW = W - 112;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.20)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = pal.dockBg;
  ctx.beginPath();
  ctx.roundRect(dockX, dockY, dockW, dockH, 30);
  ctx.fill();
  ctx.restore();

  // Scannable QR Box on left side of dock
  const qrBoxSize = format === 'story' ? 228 : 148;
  const qrX = dockX + 26;
  const qrY = dockY + (dockH - qrBoxSize) / 2;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 20);
  ctx.fill();
  ctx.restore();

  const qrDataUrl = await renderScannableQrDataUrl(product.productUrl, qrBoxSize * 2);
  if (qrDataUrl) {
    try {
      const qrImg = await loadCanvasImage(qrDataUrl);
      ctx.drawImage(qrImg, qrX + 10, qrY + 10, qrBoxSize - 20, qrBoxSize - 20);
    } catch {}
  }

  // Right side of dock: Clear Egyptian Arabic CTA + Brand & Order details
  const ctaRightX = dockX + dockW - 34;
  const ctaMaxW = dockW - qrBoxSize - 92;
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';

  ctx.fillStyle = pal.accent;
  ctx.font = `900 ${format === 'story' ? 26 : 20}px ${fontStack}`;
  ctx.fillText('امسح الكود أو افتح الرابط للطلب المباشر ✦', ctaRightX, dockY + (format === 'story' ? 38 : 26));

  ctx.fillStyle = pal.dockText;
  ctx.font = `900 ${format === 'story' ? 40 : 30}px ${fontStack}`;
  const ctaHeadline = wrapArabicText(
    ctx,
    `اطلب قطعتك الآن من ${product.brandName}`,
    ctaMaxW,
    2
  );
  ctaHeadline.forEach((line, idx) => {
    ctx.fillText(
      line,
      ctaRightX,
      dockY + (format === 'story' ? 86 : 62) + idx * (format === 'story' ? 48 : 36)
    );
  });

  // Footer contact / location / platform mark
  const metaParts: string[] = [];
  if (product.governorate) metaParts.push(product.governorate);
  if (product.workshopPhone) metaParts.push(`📞 ${product.workshopPhone}`);
  metaParts.push('منظومة الشمساوية');

  ctx.fillStyle = pal.dockSubText;
  ctx.font = `700 ${format === 'story' ? 23 : 18}px ${fontStack}`;
  ctx.fillText(
    metaParts.join('  •  ').slice(0, 56),
    ctaRightX,
    dockY + dockH - (format === 'story' ? 52 : 38)
  );
  ctx.restore();

  // 7) Export at requested quality (HD PNG vs lightweight Medium JPEG)
  if (quality === 'medium') {
    const scale = format === 'story' ? 720 / W : 800 / W;
    const medCanvas = document.createElement('canvas');
    medCanvas.width = Math.round(W * scale);
    medCanvas.height = Math.round(H * scale);
    const mCtx = medCanvas.getContext('2d');
    if (mCtx) {
      mCtx.drawImage(canvas, 0, 0, medCanvas.width, medCanvas.height);
      return medCanvas.toDataURL('image/jpeg', 0.82);
    }
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  return canvas.toDataURL('image/png', 0.96);
}

/**
 * Generate a warm, persuasive Egyptian Arabic social media caption with product details & direct link.
 */
export function buildEgyptianPostCaption(product: SocialPostProductPayload): string {
  const lines: string[] = [];
  const hasDiscount = Boolean(product.originalPrice && product.originalPrice > product.price);
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;

  lines.push(`✨ ${product.productName} — شغل يدوي أصيل من «${product.brandName}» 💛`);
  lines.push('');

  if (product.description && product.description.length > 8) {
    lines.push(product.description.slice(0, 220));
  } else {
    lines.push(
      `قطعة ${product.craftName} معمولة بحب وإتقان في كل تفصيلة علشان تفرق في بيتك أو هديتك المميزة.`
    );
  }

  if (product.dimensionsText) {
    lines.push(`📏 المقاسات: ${product.dimensionsText}`);
  }
  if (product.colors && product.colors.length > 0) {
    lines.push(`🎨 الألوان المتاحة: ${product.colors.slice(0, 4).join('، ')}`);
  }

  if (product.price > 0) {
    if (hasDiscount) {
      lines.push(
        `🔥 عرض خاص: ${product.price.toLocaleString('ar-EG')} ${product.currencySymbol} فقط (بدلاً من ${product.originalPrice!.toLocaleString('ar-EG')} ${product.currencySymbol} — وفر ${discountPct}%)!`
      );
    } else {
      lines.push(`💰 السعر: ${product.price.toLocaleString('ar-EG')} ${product.currencySymbol}`);
    }
  }

  lines.push('');
  lines.push(`🛒 اطلبها دلوقتي أونلاين بضغطة واحدة من هنا:`);
  lines.push(product.productUrl);

  const craftTag = product.craftName.replace(/\s+/g, '_').replace(/[^\u0600-\u06FF\w_]/g, '');
  const brandTag = product.brandName.replace(/\s+/g, '_').replace(/[^\u0600-\u06FF\w_]/g, '');
  lines.push('');
  lines.push(
    `#شغل_يدوي #هاند_ميد #منظومة_الشمساوية ${craftTag ? `#${craftTag}` : ''} ${brandTag ? `#${brandTag}` : ''}`.trim()
  );

  return lines.join('\n');
}
