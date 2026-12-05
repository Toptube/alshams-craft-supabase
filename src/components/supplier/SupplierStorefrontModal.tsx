import React, { useState, useRef, useEffect } from 'react';
import { UserProfile } from '../../types';
import {
  SupplierCatalogItem,
  SupplierStoreConfig,
  SupplierStoreCoupon,
} from '../../types/supplier';
import {
  ArtisanStorePromoBanner,
  DEFAULT_ARTISAN_STORE_CONFIG,
} from '../../types/artisanStoreBuilder';
import { MarketCouponConfig, MarketCouponType } from '../../types/marketplaceBuilder';
import { fetchSupplierCatalog, updateSupplierStoreConfig } from '../../db/supplierService';
import { fetchMemberPersonalProfile } from '../../db/memberProfileService';
import { QRCodeCanvas } from 'qrcode.react';
import { WhatsAppFreeAlertConfigCard } from '../common/WhatsAppFreeAlertConfigCard';
import {
  X,
  ArrowRight,
  Store,
  Palette,
  TicketPercent,
  QrCode,
  Copy,
  Check,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  User,
  Eye,
  EyeOff,
  Megaphone,
  Clock,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Pause,
  Play,
  Package,
  Globe,
  ChevronDown,
  Layers,
  Save,
  Sliders,
  BarChart3,
} from 'lucide-react';

import { ThemePreviewDecisionBar } from '../store/StorefrontThemeStudio';
import { StorePromoBannerDisplay } from '../store/StorePromoBannerDisplay';
import { SupplierPublicStoreView } from './SupplierPublicStoreView';
import {
  StoreThemeOverrides,
  StorefrontThemeId,
  WORLD_STOREFRONT_THEMES_LIST,
  normalizeStorefrontThemeId,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { StorefrontSectionId } from '../../types/artisanStoreBuilder';
import { compressImageFileToDataUrl } from '../../types/marketplaceBuilder';
import { MultilingualContentStudio } from '../common/MultilingualContentStudio';
import { PublicLocaleCode } from '../../lib/publicLocale';
import { StoreVisualStudioCanvas } from '../store/StoreVisualStudioCanvas';
import { UnifiedThemeStoreModal } from '../themes/UnifiedThemeStoreModal';
import { ThemeArchitectureThumbnail } from '../themes/ThemeArchitectureThumbnail';
import { StoreAnalyticsPanel } from '../analytics/StoreAnalyticsPanel';
import {
  DualLandingHeroEditor,
  DualLandingHeroEditorValue,
} from '../common/DualLandingHeroEditor';
import {
  HeroCustomButton,
  HeroHorizontalAlign,
  HeroImageFitMode,
  HeroMediaMode,
  HeroVerticalAlign,
  HeroYoutubeOrientation,
} from '../../types/heroLanding';
import {
  compressUploadAndReplaceMedia,
  deleteReplacedMediaIfStored,
} from '../../services/mediaStorageService';

interface SupplierStorefrontModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  onOpenPersonalProfile?: () => void;
  onPreviewPublicStore?: (slug: string) => void;
}

const DEFAULT_SUPPLIER_BANNER: ArtisanStorePromoBanner = {
  ...DEFAULT_ARTISAN_STORE_CONFIG.promoBanner,
  text: 'عروض توريد خامات مميزة للورش — أسعار جملة وقطاعي مع شحن سريع لجميع المحافظات',
  subText: 'تشكيلة كاملة من الخامات المعتمدة',
  discountLabel: 'عرض المورد',
  motionMode: 'marquee',
  orientation: 'horizontal',
  direction: 'rtl',
  speed: 'normal',
  extraMessages: [],
  showActiveCouponsInBanner: true,
};

function mergeSupplierCoupons(cfg: SupplierStoreConfig): MarketCouponConfig[] {
  if (Array.isArray(cfg.richCoupons) && cfg.richCoupons.length > 0) {
    return cfg.richCoupons;
  }
  return (cfg.coupons || []).map((c, idx) => ({
    id: `scpn_${idx}_${c.code}`,
    code: c.code,
    type: c.type || 'percent',
    value: c.value ?? c.discountPercent ?? 10,
    minOrder: c.minOrder || 0,
    buyQty: c.buyQty,
    freeQty: c.freeQty,
    description: c.description,
    endsAt: c.endsAt,
    showInBanner: c.showInBanner !== false,
    active: c.active,
    visible: true,
    createdAt: new Date().toISOString(),
  }));
}

export const SupplierStorefrontModal: React.FC<SupplierStorefrontModalProps> = ({
  isOpen,
  onClose,
  profile,
  onProfileUpdated,
  onOpenPersonalProfile,
  onPreviewPublicStore,
}) => {
  const initialCfg: SupplierStoreConfig = profile.storeConfig || {};
  const currencySymbol = profile.currencySymbol || 'ج.م';
  const currencyCode = profile.currency || 'EGP';

  const [tab, setTab] = useState<'studio' | 'appearance' | 'promotions' | 'languages' | 'order' | 'analytics' | 'qr'>('studio');
  const [brandName, setBrandName] = useState(profile.brandName || '');
  const [storeSlug, setStoreSlug] = useState(profile.storeSlug || profile.store_slug || '');
  const [phone, setPhone] = useState(profile.phoneNumber || '');
  const [governorate, setGovernorate] = useState(profile.governorate || '');

  const [tagline, setTagline] = useState(initialCfg.tagline || '');
  const [description, setDescription] = useState(initialCfg.description || '');
  const [themePreset, setThemePreset] = useState<StorefrontThemeId>(
    normalizeStorefrontThemeId(initialCfg.themePreset)
  );
  const [customThemeOverrides, setCustomThemeOverrides] = useState<StoreThemeOverrides | undefined>(
    initialCfg.customThemeOverrides
  );
  const [sectionOrder, setSectionOrder] = useState<StorefrontSectionId[]>(
    initialCfg.sectionOrder || ['promo_banner', 'hero_header', 'products_grid', 'contact_footer']
  );
  const [hiddenSections, setHiddenSections] = useState<StorefrontSectionId[]>(
    initialCfg.hiddenSections || []
  );
  const [layoutCols, setLayoutCols] = useState<1 | 2 | 3>(initialCfg.layoutCols || 2);
  const [coverImageUrl, setCoverImageUrl] = useState<string>(initialCfg.coverImageUrl || '');
  const [mobileCoverImageUrl, setMobileCoverImageUrl] = useState<string>(
    initialCfg.mobileCoverImageUrl || ''
  );
  const [showCover, setShowCover] = useState<boolean>(initialCfg.showCover !== false);
  const [heroMediaMode, setHeroMediaMode] = useState<HeroMediaMode>(
    initialCfg.heroMediaMode || 'images'
  );
  const [heroShowTextAndButtons, setHeroShowTextAndButtons] = useState<boolean>(
    initialCfg.heroShowTextAndButtons !== false
  );
  const [heroDesktopFocalX, setHeroDesktopFocalX] = useState<number>(
    initialCfg.heroDesktopFocalX ?? 50
  );
  const [heroDesktopFocalY, setHeroDesktopFocalY] = useState<number>(
    initialCfg.heroDesktopFocalY ?? 50
  );
  const [heroMobileFocalX, setHeroMobileFocalX] = useState<number>(
    initialCfg.heroMobileFocalX ?? 50
  );
  const [heroMobileFocalY, setHeroMobileFocalY] = useState<number>(
    initialCfg.heroMobileFocalY ?? 50
  );
  const [heroDesktopFit, setHeroDesktopFit] = useState<HeroImageFitMode>(
    initialCfg.heroDesktopFit || 'cover'
  );
  const [heroMobileFit, setHeroMobileFit] = useState<HeroImageFitMode>(
    initialCfg.heroMobileFit || 'cover'
  );
  const [heroYoutubeUrl, setHeroYoutubeUrl] = useState<string>(initialCfg.heroYoutubeUrl || '');
  const [heroYoutubeOrientation, setHeroYoutubeOrientation] = useState<
    HeroYoutubeOrientation | undefined
  >(initialCfg.heroYoutubeOrientation);
  const [showPersonalProfileInStore, setShowPersonalProfileInStore] = useState<boolean>(
    initialCfg.showPersonalProfileInStore !== false
  );
  const [heroImageOpacity, setHeroImageOpacity] = useState<number>(
    typeof initialCfg.heroImageOpacity === 'number' ? initialCfg.heroImageOpacity : 0.88
  );
  const [heroVerticalAlign, setHeroVerticalAlign] = useState<HeroVerticalAlign>(
    initialCfg.heroVerticalAlign || 'center'
  );
  const [heroHorizontalAlign, setHeroHorizontalAlign] = useState<HeroHorizontalAlign>(
    initialCfg.heroHorizontalAlign || 'right'
  );
  const [heroTextOffsetY, setHeroTextOffsetY] = useState<number>(initialCfg.heroTextOffsetY || 0);
  const [heroTextOffsetX, setHeroTextOffsetX] = useState<number>(initialCfg.heroTextOffsetX || 0);
  const [heroCtaText, setHeroCtaText] = useState<string>(initialCfg.heroCtaText || '');
  const [heroExtraButtons, setHeroExtraButtons] = useState<HeroCustomButton[]>(
    initialCfg.heroExtraButtons || []
  );
  const [uploadingCover, setUploadingCover] = useState(false);
  const [isStudioMenuOpen, setIsStudioMenuOpen] = useState(false);
  const [isThemeStoreOpen, setIsThemeStoreOpen] = useState(false);
  const [previewThemeId, setPreviewThemeId] = useState<StorefrontThemeId | null>(null);
  const [whatsappNumber, setWhatsappNumber] = useState(
    initialCfg.whatsappNumber || profile.phoneNumber || ''
  );
  const [telegramBotToken, setTelegramBotToken] = useState(
    initialCfg.telegramBotToken || ''
  );
  const [telegramChatId, setTelegramChatId] = useState(
    initialCfg.telegramChatId || ''
  );
  const [instagramUrl, setInstagramUrl] = useState(initialCfg.instagramUrl || '');
  const [facebookUrl, setFacebookUrl] = useState(initialCfg.facebookUrl || '');
  const supplierFilledContactsCount = [
    whatsappNumber,
    instagramUrl,
    facebookUrl,
  ].filter((v) => String(v || '').trim().length > 0).length;
  const [isSupplierContactsExpanded, setIsSupplierContactsExpanded] = useState<boolean>(
    () =>
      !Boolean(
        String(initialCfg.whatsappNumber || profile.phoneNumber || '').trim() ||
          String(initialCfg.instagramUrl || '').trim() ||
          String(initialCfg.facebookUrl || '').trim()
      )
  );
  const [shippingNote, setShippingNote] = useState(initialCfg.shippingNote || '');
  const [freeShippingAbove, setFreeShippingAbove] = useState<number>(
    Number(initialCfg.freeShippingAbove || 0)
  );
  const [showWholesalePricesPublicly, setShowWholesalePricesPublicly] = useState(
    initialCfg.showWholesalePricesPublicly !== false
  );
  const [enabledLanguages, setEnabledLanguages] = useState<PublicLocaleCode[]>(
    (initialCfg.enabledLanguages as PublicLocaleCode[]) || ['ar', 'en']
  );
  const [defaultLanguage, setDefaultLanguage] = useState<PublicLocaleCode>(
    (initialCfg.defaultLanguage as PublicLocaleCode) || 'ar'
  );
  const [logoArUrl, setLogoArUrl] = useState<string>(initialCfg.logoArUrl || '');
  const [logoEnUrl, setLogoEnUrl] = useState<string>(initialCfg.logoEnUrl || '');
  const [translations, setTranslations] = useState<
    Partial<Record<PublicLocaleCode, Record<string, string | undefined>>>
  >((initialCfg.translations as any) || {});

  // Animated Banner State
  const [promoBanner, setPromoBanner] = useState<ArtisanStorePromoBanner>({
    ...DEFAULT_SUPPLIER_BANNER,
    ...(initialCfg.promoBanner || {}),
  });
  const [newExtraMsg, setNewExtraMsg] = useState('');

  // Multi-Coupon State
  const [richCoupons, setRichCoupons] = useState<MarketCouponConfig[]>(() =>
    mergeSupplierCoupons(initialCfg)
  );
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<MarketCouponType>('percent');
  const [newCouponVal, setNewCouponVal] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('0');
  const [newCouponBuyQty, setNewCouponBuyQty] = useState('2');
  const [newCouponFreeQty, setNewCouponFreeQty] = useState('1');
  const [newCouponDesc, setNewCouponDesc] = useState('');
  const [newCouponEndsAt, setNewCouponEndsAt] = useState('');
  const [newCouponShowInBanner, setNewCouponShowInBanner] = useState(true);

  // Drag & Drop Product Reordering State
  const [catalogItems, setCatalogItems] = useState<SupplierCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [productOrderIds, setProductOrderIds] = useState<string[]>(initialCfg.productOrderIds || []);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const qrWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const cfg: SupplierStoreConfig = profile.storeConfig || {};
    setBrandName(profile.brandName || '');
    setStoreSlug(profile.storeSlug || profile.store_slug || '');
    setPhone(profile.phoneNumber || '');
    setGovernorate(profile.governorate || '');
    setTagline(cfg.tagline || '');
    setDescription(cfg.description || '');
    setThemePreset(normalizeStorefrontThemeId(cfg.themePreset));
    setCustomThemeOverrides(cfg.customThemeOverrides);
    setSectionOrder(cfg.sectionOrder || ['promo_banner', 'hero_header', 'products_grid', 'contact_footer']);
    setHiddenSections(cfg.hiddenSections || []);
    setLayoutCols(cfg.layoutCols || 2);
    setCoverImageUrl(cfg.coverImageUrl || '');
    setMobileCoverImageUrl(cfg.mobileCoverImageUrl || '');
    setShowCover(cfg.showCover !== false);
    setHeroMediaMode(cfg.heroMediaMode || 'images');
    setHeroShowTextAndButtons(cfg.heroShowTextAndButtons !== false);
    setHeroDesktopFocalX(cfg.heroDesktopFocalX ?? 50);
    setHeroDesktopFocalY(cfg.heroDesktopFocalY ?? 50);
    setHeroMobileFocalX(cfg.heroMobileFocalX ?? 50);
    setHeroMobileFocalY(cfg.heroMobileFocalY ?? 50);
    setHeroDesktopFit(cfg.heroDesktopFit || 'cover');
    setHeroMobileFit(cfg.heroMobileFit || 'cover');
    setHeroYoutubeUrl(cfg.heroYoutubeUrl || '');
    setHeroYoutubeOrientation(cfg.heroYoutubeOrientation);
    setShowPersonalProfileInStore(cfg.showPersonalProfileInStore !== false);
    setHeroImageOpacity(typeof cfg.heroImageOpacity === 'number' ? cfg.heroImageOpacity : 0.88);
    setHeroVerticalAlign(cfg.heroVerticalAlign || 'center');
    setHeroHorizontalAlign(cfg.heroHorizontalAlign || 'right');
    setHeroTextOffsetY(cfg.heroTextOffsetY || 0);
    setHeroTextOffsetX(cfg.heroTextOffsetX || 0);
    setHeroCtaText(cfg.heroCtaText || '');
    setHeroExtraButtons(cfg.heroExtraButtons || []);
    setWhatsappNumber(cfg.whatsappNumber || profile.phoneNumber || '');
    setTelegramBotToken(cfg.telegramBotToken || '');
    setTelegramChatId(cfg.telegramChatId || '');
    setInstagramUrl(cfg.instagramUrl || '');
    setFacebookUrl(cfg.facebookUrl || '');
    setShippingNote(cfg.shippingNote || '');
    setFreeShippingAbove(Number(cfg.freeShippingAbove || 0));
    setShowWholesalePricesPublicly(cfg.showWholesalePricesPublicly !== false);
    setPromoBanner({ ...DEFAULT_SUPPLIER_BANNER, ...(cfg.promoBanner || {}) });
    setRichCoupons(mergeSupplierCoupons(cfg));
    setProductOrderIds(Array.isArray(cfg.productOrderIds) ? cfg.productOrderIds : []);
    setFeedback(null);

    let active = true;
    setLoadingCatalog(true);
    fetchSupplierCatalog()
      .then((list) => {
        if (!active) return;
        const inStoreList = list.filter((x) => x.inStore !== false);
        const savedIds = Array.isArray(cfg.productOrderIds) ? cfg.productOrderIds : [];
        const rank = new Map(savedIds.map((id, i) => [id, i]));
        const sorted = [...inStoreList].sort(
          (a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999)
        );
        setCatalogItems(sorted);
        setProductOrderIds(sorted.map((x) => x.id));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    const targetId = profile.supplierId || profile.id || '';
    if (targetId) {
      fetchMemberPersonalProfile(targetId, 'owner')
        .then((res) => {
          if (!active || !res.success || !res.profile) return;
          if (res.profile.storyText && res.profile.storyText.trim()) {
            setDescription(res.profile.storyText.trim());
          }
          if (res.profile.bioHeadline && res.profile.bioHeadline.trim() && !cfg.tagline) {
            setTagline(res.profile.bioHeadline.trim());
          }
          if (res.profile.phone && !profile.phoneNumber) {
            setPhone(res.profile.phone);
          }
          if (res.profile.governorate && !profile.governorate) {
            setGovernorate(res.profile.governorate);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const effectiveSlug = (storeSlug || profile.id || '').trim();
  const publicOrigin =
    ((typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PUBLIC_APP_URL) ||
      (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const storeUrl = `${publicOrigin}/supplier/${encodeURIComponent(effectiveSlug)}`;

  const toLegacyCoupons = (list: MarketCouponConfig[]): SupplierStoreCoupon[] =>
    list.map((c) => ({
      code: c.code,
      discountPercent: c.type === 'percent' ? c.value : 0,
      active: c.active,
      type: c.type,
      value: c.value,
      minOrder: c.minOrder,
      buyQty: c.buyQty,
      freeQty: c.freeQty,
      description: c.description,
      endsAt: c.endsAt,
      showInBanner: c.showInBanner,
    }));

  const buildCurrentConfig = (
    themeOverride?: StorefrontThemeId,
    overridesParam?: StoreThemeOverrides,
    configPatch?: Partial<SupplierStoreConfig>
  ): SupplierStoreConfig => {
    const resolvedOverrideSpec = themeOverride ? resolveStorefrontTheme(themeOverride) : null;
    const effectiveOverrides =
      overridesParam !== undefined
        ? overridesParam
        : themeOverride
        ? {}
        : customThemeOverrides;
    const effectiveCols = resolvedOverrideSpec
      ? ((resolvedOverrideSpec.defaultLayoutCols || 2) as 1 | 2 | 3)
      : layoutCols;
    return {
      ...initialCfg,
      tagline: tagline.trim(),
      description: description.trim(),
      themePreset: themeOverride || themePreset,
      customThemeOverrides: effectiveOverrides,
      sectionOrder,
      hiddenSections,
      layoutCols: effectiveCols,
      coverImageUrl,
      mobileCoverImageUrl,
      showCover,
      heroMediaMode,
      heroShowTextAndButtons,
      heroDesktopFocalX,
      heroDesktopFocalY,
      heroMobileFocalX,
      heroMobileFocalY,
      heroDesktopFit,
      heroMobileFit,
      heroYoutubeUrl: heroYoutubeUrl.trim(),
      heroYoutubeOrientation,
      showPersonalProfileInStore,
      heroImageOpacity,
      heroVerticalAlign,
      heroHorizontalAlign,
      heroTextOffsetY,
      heroTextOffsetX,
      heroCtaText: heroCtaText.trim(),
      heroExtraButtons,
      whatsappNumber: whatsappNumber.trim(),
      telegramBotToken: telegramBotToken.trim(),
      telegramChatId: telegramChatId.trim(),
      instagramUrl: instagramUrl.trim(),
      facebookUrl: facebookUrl.trim(),
      shippingNote: shippingNote.trim(),
      freeShippingAbove: Number(freeShippingAbove || 0),
      showWholesalePricesPublicly,
      coupons: toLegacyCoupons(richCoupons),
      richCoupons,
      promoBanner,
      productOrderIds,
      enabledLanguages,
      defaultLanguage,
      logoArUrl,
      logoEnUrl,
      translations: translations as any,
      ...(configPatch || {}),
    };
  };

  const handleSave = async (
    themeOverride?: StorefrontThemeId,
    overridesParam?: StoreThemeOverrides,
    configPatch?: Partial<SupplierStoreConfig>
  ): Promise<boolean> => {
    setSaving(true);
    setFeedback(null);
    const nextConfig = buildCurrentConfig(themeOverride, overridesParam, configPatch);

    const res = await updateSupplierStoreConfig(nextConfig, {
      brandName: brandName.trim(),
      storeSlug: storeSlug.trim(),
      phone: phone.trim(),
      governorate: governorate.trim(),
    });
    setSaving(false);

    if (!res.success || !res.supplier) {
      setFeedback({ text: res.error || 'تعذر حفظ إعدادات المتجر', isError: true });
      return false;
    }

    if (themeOverride) {
      setThemePreset(themeOverride);
      setCustomThemeOverrides(overridesParam ?? {});
      const themeSpec = resolveStorefrontTheme(themeOverride);
      setLayoutCols((themeSpec.defaultLayoutCols || 2) as 1 | 2 | 3);
    } else if (overridesParam !== undefined) {
      setCustomThemeOverrides(overridesParam);
    }

    const updatedProfile: UserProfile = {
      ...profile,
      brandName: res.supplier.brandName,
      storeSlug: res.supplier.storeSlug,
      store_slug: res.supplier.storeSlug,
      phoneNumber: res.supplier.phone,
      governorate: res.supplier.governorate,
      storeConfig: res.supplier.storeConfig,
    };
    onProfileUpdated(updatedProfile);
    window.dispatchEvent(
      new CustomEvent('alshams_profile_synced', {
        detail: {
          brandName: res.supplier.brandName,
          phoneNumber: res.supplier.phone,
          governorate: res.supplier.governorate,
          storyText: nextConfig.description,
          bioHeadline: nextConfig.tagline,
        },
      })
    );
    setFeedback({ text: 'تم حفظ إعدادات متجر المورد وترتيب المنتجات والبانر بنجاح!' });
    return true;
  };

  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCouponCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return;
    const val =
      newCouponType === 'free_shipping' || newCouponType === 'bogo'
        ? 0
        : Math.max(1, Number(newCouponVal) || 10);
    const created: MarketCouponConfig = {
      id: `scpn_${Date.now()}`,
      code,
      type: newCouponType,
      value: val,
      minOrder: Math.max(0, Number(newCouponMin) || 0),
      buyQty: newCouponType === 'bogo' ? Math.max(1, parseInt(newCouponBuyQty, 10) || 2) : undefined,
      freeQty: newCouponType === 'bogo' ? Math.max(1, parseInt(newCouponFreeQty, 10) || 1) : undefined,
      currencyCode,
      endsAt: newCouponEndsAt ? new Date(newCouponEndsAt).toISOString() : undefined,
      showInBanner: newCouponShowInBanner,
      description: newCouponDesc.trim() || undefined,
      active: true,
      visible: true,
      createdAt: new Date().toISOString(),
    };
    setRichCoupons((prev) => [created, ...prev.filter((c) => c.code !== code)]);
    setNewCouponCode('');
    setNewCouponDesc('');
    setNewCouponEndsAt('');
  };

  const reorderItemsList = (nextList: SupplierCatalogItem[]) => {
    setCatalogItems(nextList);
    setProductOrderIds(nextList.map((x) => x.id));
  };

  const handleReorderDrop = (srcId: string, targetId: string) => {
    if (!srcId || !targetId || srcId === targetId) return;
    const list = [...catalogItems];
    const from = list.findIndex((i) => i.id === srcId);
    const to = list.findIndex((i) => i.id === targetId);
    if (from === -1 || to === -1) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    reorderItemsList(list);
  };

  const handleMoveItemStep = (id: string, delta: -1 | 1) => {
    const list = [...catalogItems];
    const idx = list.findIndex((i) => i.id === id);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(nextIdx, 0, moved);
    reorderItemsList(list);
  };

  const handleDownloadQr = () => {
    const canvas = qrWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `supplier-qr-${effectiveSlug}.png`;
    a.click();
  };

  if (previewThemeId) {
    return (
      <div className="fixed inset-0 z-50 bg-[#060B18] overflow-y-auto flex flex-col">
        <ThemePreviewDecisionBar
          previewThemeId={previewThemeId}
          savedThemeId={themePreset}
          saving={saving}
          onChangePreviewTheme={(id) => setPreviewThemeId(id)}
          onConfirmApply={async (chosenId) => {
            const ok = await handleSave(chosenId);
            if (ok) {
              setPreviewThemeId(null);
            }
          }}
          onCancel={() => setPreviewThemeId(null)}
        />
        <div className="flex-1">
          <SupplierPublicStoreView
            slug={effectiveSlug}
            profile={profile}
            isOwnerPreview={true}
            previewThemeOverride={previewThemeId}
            onClosePreview={() => setPreviewThemeId(null)}
            onNavigateToSuppliersMarket={() => setPreviewThemeId(null)}
            onNavigateToCentralMarket={() => setPreviewThemeId(null)}
            onNavigateToApp={() => setPreviewThemeId(null)}
            localSupplierOverride={{
              brandName: brandName.trim() || profile.brandName || 'متجر المورد',
              storeSlug: effectiveSlug,
              phone: phone.trim(),
              governorate: governorate.trim(),
              storeConfig: buildCurrentConfig(previewThemeId),
            }}
          />
        </div>
      </div>
    );
  }

  const activeTheme = resolveStorefrontTheme(themePreset, customThemeOverrides);
  const supplierDockItems: Array<{
    id: 'studio' | 'appearance' | 'order' | 'promotions' | 'analytics' | 'languages' | 'qr';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'studio', label: 'الواجهة', icon: Layers },
    { id: 'appearance', label: 'المظهر', icon: Palette },
    { id: 'order', label: 'الخامات', icon: GripVertical },
    { id: 'promotions', label: 'العروض', icon: Megaphone },
    { id: 'analytics', label: 'التحليلات', icon: BarChart3 },
    { id: 'languages', label: 'الهوية', icon: Globe },
    { id: 'qr', label: 'المشاركة', icon: QrCode },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F2ECE1] dark:bg-[#060C1A] flex flex-col overflow-hidden overscroll-x-none touch-pan-y text-right"
      dir="rtl"
    >
      {/* Ultra-Slim Unified Supplier Studio Top Bar: Back + Store Name + Active Theme + Dropdown Menu */}
      <header className="h-[56px] px-3 sm:px-5 bg-[#FFFDF8] dark:bg-[#0B1326] border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center justify-between gap-2 shrink-0 relative z-30">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="رجوع"
            className="h-8 w-8 sm:w-auto sm:px-2.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowRight className="w-4 h-4 text-[#EA580C]" />
            <span className="hidden sm:inline">رجوع</span>
          </button>

          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate leading-tight">
              {brandName || profile.brandName || 'متجر المورد'}
            </h2>
            <button
              type="button"
              onClick={() => setIsThemeStoreOpen(true)}
              className="text-[10px] font-bold text-[#EA580C] dark:text-amber-400 hover:underline truncate flex items-center gap-1 cursor-pointer max-w-full"
            >
              <Palette className="w-3 h-3 shrink-0" />
              <span className="truncate">السمة: {activeTheme.nameAr}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewThemeId(themePreset)}
            className="h-8 px-2.5 rounded-xl bg-[#0C1427] dark:bg-[#132040] hover:bg-[#EA580C] text-[#FBBF24] hover:text-white border border-[#22355E] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition"
            title="معاينة المتجر العام"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">معاينة</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="h-8 px-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{saving ? 'حفظ...' : 'حفظ'}</span>
          </button>

          {/* Compact Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsStudioMenuOpen((v) => !v)}
              className={`h-8 px-2.5 rounded-xl border text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                isStudioMenuOpen
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-[#EFE9DC] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>الأدوات</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  isStudioMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isStudioMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsStudioMenuOpen(false)}
                />
                <div className="absolute left-0 mt-1.5 w-64 rounded-2xl bg-[#FFFDF8] dark:bg-[#0B1326] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl p-2 z-50 space-y-1 text-right">
                  <div className="px-2.5 py-2 rounded-xl bg-[#EFE9DC]/80 dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] mb-1">
                    <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] block">
                      السمة المفعّلة لمتجر المورد
                    </span>
                    <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] block truncate">
                      {activeTheme.nameAr}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsStudioMenuOpen(false);
                      setIsThemeStoreOpen(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black flex items-center justify-between cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Palette className="w-4 h-4" />
                      <span>متجر السمات ({WORLD_STOREFRONT_THEMES_LIST.length})</span>
                    </span>
                    <span className="text-[10px] opacity-90">تغيير</span>
                  </button>

                  <div className="h-px bg-[#D4CCBC] dark:bg-[#1E2E52] my-1" />

                  {[
                    { id: 'studio' as const, label: 'الواجهة والترتيب المباشر', icon: Layers, meta: 'سحب وإفلات' },
                    { id: 'analytics' as const, label: 'تحليلات المتجر والنقرات', icon: BarChart3, meta: 'مباشر' },
                    { id: 'appearance' as const, label: 'المظهر والبيانات والتواصل', icon: Palette, meta: activeTheme.nameAr },
                    { id: 'order' as const, label: 'ترتيب الخامات', icon: GripVertical, meta: `${catalogItems.length}` },
                    { id: 'promotions' as const, label: 'البانر وأكواد الخصم', icon: Megaphone, meta: `${richCoupons.length}` },
                    { id: 'languages' as const, label: 'اللغات والشعار', icon: Globe, meta: `${enabledLanguages.length}` },
                    { id: 'qr' as const, label: 'رابط المتجر و QR', icon: QrCode, meta: 'مشاركة' },
                  ].map((item) => {
                    const ItemIcon = item.icon;
                    const isCur = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setIsStudioMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
                          isCur
                            ? 'bg-[#F5DFC6]/70 dark:bg-[#132040] text-[#C2410C] dark:text-amber-300 font-black'
                            : 'hover:bg-[#EFE9DC] dark:hover:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <ItemIcon className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] shrink-0 truncate max-w-[70px]">
                          {item.meta}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-2 font-bold text-xs flex items-center justify-center gap-2 border-b ${
            feedback.isError
              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300'
          }`}
        >
          {feedback.isError ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 0 (DEFAULT): Live Interactive Supplier Visual Studio Canvas */}
      {tab === 'studio' ? (
        <StoreVisualStudioCanvas
          role="supplier"
          storeName={brandName || profile.brandName || 'متجر المورد'}
          storeLogo={
            logoArUrl ||
            (profile as any)?.logo_url ||
            profile.logoUrl ||
            profile.logoBase64
          }
          currencySymbol={currencySymbol}
          themeId={themePreset}
          customOverrides={customThemeOverrides}
          onChangeOverrides={setCustomThemeOverrides}
          sectionOrder={sectionOrder}
          hiddenSections={hiddenSections}
          onChangeSectionOrder={setSectionOrder}
          onToggleSectionVisibility={(secId) =>
            setHiddenSections((prev) =>
              prev.includes(secId) ? prev.filter((x) => x !== secId) : [...prev, secId]
            )
          }
          layoutCols={layoutCols}
          onChangeLayoutCols={setLayoutCols}
          coverUrl={coverImageUrl}
          uploadingCover={uploadingCover}
          onUploadCoverFile={async (file) => {
            setUploadingCover(true);
            try {
              const { url, sizeKb, deletedOld } = await compressUploadAndReplaceMedia(file, {
                previousUrl: coverImageUrl,
                folder: 'covers',
                filePrefix: 'supplier_hero_desktop',
                maxWidth: 1600,
                maxHeight: 1080,
                targetMaxKb: 95,
              });
              setCoverImageUrl(url);
              setShowCover(true);
              await handleSave(undefined, undefined, { coverImageUrl: url, showCover: true });
              setFeedback({
                text: `تم ضغط ورفع الغلاف (${sizeKb} ك.ب)${deletedOld ? ' وحذف الصورة القديمة' : ''} وحفظه سحابياً فوراً`,
              });
            } catch {
              setFeedback({ text: 'تعذر رفع الصورة', isError: true });
            } finally {
              setUploadingCover(false);
            }
          }}
          onRemoveCover={async () => {
            const oldUrl = coverImageUrl;
            setCoverImageUrl('');
            await deleteReplacedMediaIfStored(oldUrl);
            await handleSave(undefined, undefined, { coverImageUrl: '' });
            setFeedback({ text: 'تم حذف صورة الغلاف نهائياً وتحديث المتجر سحابياً' });
          }}
          headline={tagline}
          onChangeHeadline={setTagline}
          subtitle={description}
          onChangeSubtitle={setDescription}
          promoBannerText={promoBanner.text}
          promoBannerEnabled={promoBanner.enabled}
          items={catalogItems.map((it) => ({
            id: it.id,
            name: it.name,
            price: Number(it.retailPrice || it.wholesalePrice || 0),
            unit: it.unit,
            category: it.sectionId,
            imageUrl: it.images?.[0],
            isVisible: it.inStore !== false,
          }))}
          onReorderItems={handleReorderDrop}
          onMoveItemStep={handleMoveItemStep}
          contactPhone={whatsappNumber || phone}
          saving={saving}
          onSaveCloud={async () => {
            await handleSave();
          }}
          onOpenThemeStore={() => setIsThemeStoreOpen(true)}
          onOpenFullPreview={() => setPreviewThemeId(themePreset)}
          onJumpToTab={(t) => setTab(t as any)}
          heroCtaText={heroCtaText}
          onChangeHeroCtaText={setHeroCtaText}
          showPersonalProfileInStore={showPersonalProfileInStore}
          onTogglePersonalProfileInStore={() =>
            setShowPersonalProfileInStore((prev) => !prev)
          }
          heroEditorValue={{
            heroMediaMode,
            heroImageVisible: showCover,
            heroShowTextAndButtons,
            heroDesktopBg: coverImageUrl,
            heroMobileBg: mobileCoverImageUrl,
            heroDesktopFocalX,
            heroDesktopFocalY,
            heroMobileFocalX,
            heroMobileFocalY,
            heroDesktopFit,
            heroMobileFit,
            heroYoutubeUrl,
            heroYoutubeOrientation,
            heroImageOpacity,
            heroVerticalAlign,
            heroHorizontalAlign,
            heroTextOffsetY,
            heroTextOffsetX,
            heroExtraButtons,
          }}
          onChangeHeroEditor={(nextHero: DualLandingHeroEditorValue) => {
            setHeroMediaMode(nextHero.heroMediaMode || 'images');
            setShowCover(nextHero.heroImageVisible);
            setHeroShowTextAndButtons(nextHero.heroShowTextAndButtons !== false);
            setCoverImageUrl(nextHero.heroDesktopBg);
            setMobileCoverImageUrl(nextHero.heroMobileBg);
            setHeroDesktopFocalX(nextHero.heroDesktopFocalX ?? 50);
            setHeroDesktopFocalY(nextHero.heroDesktopFocalY ?? 50);
            setHeroMobileFocalX(nextHero.heroMobileFocalX ?? 50);
            setHeroMobileFocalY(nextHero.heroMobileFocalY ?? 50);
            setHeroDesktopFit(nextHero.heroDesktopFit || 'cover');
            setHeroMobileFit(nextHero.heroMobileFit || 'cover');
            setHeroYoutubeUrl(nextHero.heroYoutubeUrl || '');
            setHeroYoutubeOrientation(nextHero.heroYoutubeOrientation);
            setHeroImageOpacity(nextHero.heroImageOpacity);
            setHeroVerticalAlign(nextHero.heroVerticalAlign);
            setHeroHorizontalAlign(nextHero.heroHorizontalAlign);
            setHeroTextOffsetY(nextHero.heroTextOffsetY);
            setHeroTextOffsetX(nextHero.heroTextOffsetX);
            setHeroExtraButtons(nextHero.heroExtraButtons);
          }}
          onAutoCloudSyncHero={async (nextHero: DualLandingHeroEditorValue) => {
            await handleSave(undefined, undefined, {
              heroMediaMode: nextHero.heroMediaMode || 'images',
              showCover: nextHero.heroImageVisible,
              heroShowTextAndButtons: nextHero.heroShowTextAndButtons !== false,
              coverImageUrl: nextHero.heroDesktopBg,
              mobileCoverImageUrl: nextHero.heroMobileBg,
              heroDesktopFocalX: nextHero.heroDesktopFocalX,
              heroDesktopFocalY: nextHero.heroDesktopFocalY,
              heroMobileFocalX: nextHero.heroMobileFocalX,
              heroMobileFocalY: nextHero.heroMobileFocalY,
              heroDesktopFit: nextHero.heroDesktopFit,
              heroMobileFit: nextHero.heroMobileFit,
              heroYoutubeUrl: nextHero.heroYoutubeUrl,
              heroYoutubeOrientation: nextHero.heroYoutubeOrientation,
              heroImageOpacity: nextHero.heroImageOpacity,
              heroVerticalAlign: nextHero.heroVerticalAlign,
              heroHorizontalAlign: nextHero.heroHorizontalAlign,
              heroTextOffsetY: nextHero.heroTextOffsetY,
              heroTextOffsetX: nextHero.heroTextOffsetX,
              heroExtraButtons: nextHero.heroExtraButtons,
            });
          }}
          onNotifySuccess={(msg) => setFeedback({ text: msg })}
          onNotifyError={(msg) => setFeedback({ text: msg, isError: true })}
        />
      ) : (
        /* Other Studio Tabs Scrollable Container */
        <div className="p-4 sm:p-5 pb-24 overflow-y-auto overscroll-x-none touch-pan-y space-y-4 text-xs flex-1 max-w-5xl w-full mx-auto">

          {tab === 'appearance' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">اسم المتجر</label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">رابط المتجر المختصر (Slug)</label>
                  <input
                    type="text"
                    value={storeSlug}
                    onChange={(e) => setStoreSlug(e.target.value)}
                    placeholder="shorouk-yarns"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono font-bold text-left"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">هاتف المتجر</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono font-bold text-left"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">المحافظة</label>
                  <input
                    type="text"
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">العبارة التعريفية المختصرة</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="مثال: أجود خيوط المكرمية والكروشيه بالجملة والقطاعي"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="font-bold">نبذة المتجر وقصة المورد</label>
                  {onOpenPersonalProfile && (
                    <button
                      type="button"
                      onClick={onOpenPersonalProfile}
                      className="px-2.5 py-1 rounded-lg bg-[#0C1427] dark:bg-[#132040] text-[#FBBF24] border border-[#22355E] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <User className="w-3 h-3" />
                      <span>فتح صفحتي الشخصية ومعرض الأعمال</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اكتب نبذة عن متجرك، خبرتك في الخامات، ومواعيد التجهيز والشحن..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFE9DC]/60 dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-24 aspect-[16/10] rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] shrink-0">
                    <ThemeArchitectureThumbnail theme={activeTheme} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black text-[#EA580C] dark:text-amber-400 block">
                      السمة المفعّلة حالياً · {activeTheme.craftCategory}
                    </span>
                    <h5 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                      {activeTheme.nameAr}
                    </h5>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                      {activeTheme.architectureTagAr} — {WORLD_STOREFRONT_THEMES_LIST.length} سمة احترافية
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsThemeStoreOpen(true)}
                  className="h-10 px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
                >
                  <Palette className="w-4 h-4" />
                  <span>فتح متجر السمات ({WORLD_STOREFRONT_THEMES_LIST.length})</span>
                </button>
              </div>

              {/* Dual-Screen Landing Hero Studio (Desktop 16:9 + Mobile 9:16 + Drag Framing + Gallery Slideshow + YouTube Video) */}
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#EFE9DC]/60 dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-black text-xs">بطاقة الصفحة الشخصية والتعريف داخل متجر المورد</p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      أخفِ البطاقة بالعين للاكتفاء بالواجهة الترحيبية أو الدخول مباشرة على الخامات والعروض
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPersonalProfileInStore((prev) => !prev)}
                    className={`px-3 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer transition ${
                      showPersonalProfileInStore
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                    }`}
                  >
                    {showPersonalProfileInStore ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span>{showPersonalProfileInStore ? 'ظاهرة' : 'مخفية'}</span>
                  </button>
                </div>

                <div>
                  <label className="block font-bold mb-1">نص الزر الرئيسي على واجهة المتجر الترحيبية</label>
                  <input
                    type="text"
                    value={heroCtaText}
                    onChange={(e) => setHeroCtaText(e.target.value)}
                    placeholder="تصفح كتالوج الخامات"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                  />
                </div>

                <DualLandingHeroEditor
                  title="واجهة الترحيب وغلاف متجر المورد (صور / معرض متحرك / فيديو يوتيوب)"
                  subtitle="ارفع صورة واحدة واضبطها بالسحب والإفلات، أو صورتين، أو اعرض معرض أعمالك متحرك، أو فيديو يوتيوب — تُضغط الصور تلقائياً لكيلوبايت خفيفة وتُحذف القديمة تلقائياً."
                  storageFolder="covers"
                  filePrefix="supplier_hero"
                  value={{
                    heroMediaMode,
                    heroImageVisible: showCover,
                    heroShowTextAndButtons,
                    heroDesktopBg: coverImageUrl,
                    heroMobileBg: mobileCoverImageUrl,
                    heroDesktopFocalX,
                    heroDesktopFocalY,
                    heroMobileFocalX,
                    heroMobileFocalY,
                    heroDesktopFit,
                    heroMobileFit,
                    heroYoutubeUrl,
                    heroYoutubeOrientation,
                    heroImageOpacity,
                    heroVerticalAlign,
                    heroHorizontalAlign,
                    heroTextOffsetY,
                    heroTextOffsetX,
                    heroExtraButtons,
                  }}
                  previewEyebrow="متجر توريد خامات معتمد"
                  previewTitle={brandName || 'متجر المورد'}
                  previewSubtitle={tagline || description || undefined}
                  previewPrimaryCta={heroCtaText || 'تصفح كتالوج الخامات'}
                  accentBg={activeTheme.accentBg}
                  accentInk={activeTheme.accentInk}
                  galleryPreviewImages={catalogItems
                    .map((it) => it.images?.[0] || '')
                    .filter(Boolean)}
                  onChange={(nextHero) => {
                    setHeroMediaMode(nextHero.heroMediaMode || 'images');
                    setShowCover(nextHero.heroImageVisible);
                    setHeroShowTextAndButtons(nextHero.heroShowTextAndButtons !== false);
                    setCoverImageUrl(nextHero.heroDesktopBg);
                    setMobileCoverImageUrl(nextHero.heroMobileBg);
                    setHeroDesktopFocalX(nextHero.heroDesktopFocalX ?? 50);
                    setHeroDesktopFocalY(nextHero.heroDesktopFocalY ?? 50);
                    setHeroMobileFocalX(nextHero.heroMobileFocalX ?? 50);
                    setHeroMobileFocalY(nextHero.heroMobileFocalY ?? 50);
                    setHeroDesktopFit(nextHero.heroDesktopFit || 'cover');
                    setHeroMobileFit(nextHero.heroMobileFit || 'cover');
                    setHeroYoutubeUrl(nextHero.heroYoutubeUrl || '');
                    setHeroYoutubeOrientation(nextHero.heroYoutubeOrientation);
                    setHeroImageOpacity(nextHero.heroImageOpacity);
                    setHeroVerticalAlign(nextHero.heroVerticalAlign);
                    setHeroHorizontalAlign(nextHero.heroHorizontalAlign);
                    setHeroTextOffsetY(nextHero.heroTextOffsetY);
                    setHeroTextOffsetX(nextHero.heroTextOffsetX);
                    setHeroExtraButtons(nextHero.heroExtraButtons);
                  }}
                  onAutoCloudSync={async (nextHero) => {
                    await handleSave(undefined, undefined, {
                      heroMediaMode: nextHero.heroMediaMode || 'images',
                      showCover: nextHero.heroImageVisible,
                      heroShowTextAndButtons: nextHero.heroShowTextAndButtons !== false,
                      coverImageUrl: nextHero.heroDesktopBg,
                      mobileCoverImageUrl: nextHero.heroMobileBg,
                      heroDesktopFocalX: nextHero.heroDesktopFocalX,
                      heroDesktopFocalY: nextHero.heroDesktopFocalY,
                      heroMobileFocalX: nextHero.heroMobileFocalX,
                      heroMobileFocalY: nextHero.heroMobileFocalY,
                      heroDesktopFit: nextHero.heroDesktopFit,
                      heroMobileFit: nextHero.heroMobileFit,
                      heroYoutubeUrl: nextHero.heroYoutubeUrl,
                      heroYoutubeOrientation: nextHero.heroYoutubeOrientation,
                      heroImageOpacity: nextHero.heroImageOpacity,
                      heroVerticalAlign: nextHero.heroVerticalAlign,
                      heroHorizontalAlign: nextHero.heroHorizontalAlign,
                      heroTextOffsetY: nextHero.heroTextOffsetY,
                      heroTextOffsetX: nextHero.heroTextOffsetX,
                      heroExtraButtons: nextHero.heroExtraButtons,
                    });
                  }}
                  onNotifySuccess={(msg) => setFeedback({ text: msg })}
                  onNotifyError={(msg) => setFeedback({ text: msg, isError: true })}
                />
              </div>

              {/* Collapsible Supplier Contact Numbers & Social Links */}
              <div className="p-3.5 rounded-2xl bg-[#EFE9DC]/60 dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                <button
                  type="button"
                  onClick={() => setIsSupplierContactsExpanded((prev) => !prev)}
                  aria-expanded={isSupplierContactsExpanded}
                  className="w-full flex items-center justify-between gap-2 text-right cursor-pointer"
                >
                  <div className="min-w-0">
                    <h5 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex flex-wrap items-center gap-1.5">
                      <span>أرقام وروابط التواصل الخاصة بالمورد</span>
                      {supplierFilledContactsCount > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                          <CheckCircle2 className="w-3 h-3" />
                          مضبوط ({supplierFilledContactsCount})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EA580C]/15 text-[#C2410C] dark:text-amber-300 text-[10px] font-black">
                          غير مكتمل
                        </span>
                      )}
                    </h5>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-0.5">
                      {!isSupplierContactsExpanded && supplierFilledContactsCount > 0
                        ? 'تم حفظ أرقام وروابط التواصل — اضغط هنا للفتح أو التعديل.'
                        : 'أضف رقم الواتساب للطلبات وروابط صفحاتك الاجتماعية.'}
                    </p>
                  </div>
                  <span className="w-8 h-8 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white/80 dark:bg-[#0D162E] text-[#475569] dark:text-[#CBD5E1] flex items-center justify-center shrink-0">
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isSupplierContactsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {isSupplierContactsExpanded && (
                  <div className="pt-2.5 border-t border-[#D4CCBC]/70 dark:border-[#22355E] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold mb-1">رقم الواتساب للطلبات</label>
                        <input
                          type="tel"
                          value={whatsappNumber}
                          onChange={(e) => setWhatsappNumber(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono text-left"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">رابط Instagram</label>
                        <input
                          type="url"
                          value={instagramUrl}
                          onChange={(e) => setInstagramUrl(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono text-left"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">رابط Facebook</label>
                        <input
                          type="url"
                          value={facebookUrl}
                          onChange={(e) => setFacebookUrl(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono text-left"
                        />
                      </div>
                    </div>
                    {supplierFilledContactsCount > 0 && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setIsSupplierContactsExpanded(false)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>تم — طي القائمة</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <WhatsAppFreeAlertConfigCard
                botToken={telegramBotToken}
                chatId={telegramChatId}
                onChangeTelegram={(nextToken, nextChatId) => {
                  setTelegramBotToken(nextToken);
                  setTelegramChatId(nextChatId);
                }}
                onAutoSaveTelegram={async (nextToken, nextChatId) => {
                  setTelegramBotToken(nextToken);
                  setTelegramChatId(nextChatId);
                  try {
                    const nextConfig: SupplierStoreConfig = {
                      ...buildCurrentConfig(),
                      telegramBotToken: nextToken.trim(),
                      telegramChatId: nextChatId.trim(),
                    };
                    const res = await updateSupplierStoreConfig(nextConfig, {
                      brandName: brandName.trim(),
                      storeSlug: storeSlug.trim(),
                      phone: phone.trim(),
                      governorate: governorate.trim(),
                    });
                    if (res.success && res.supplier) {
                      onProfileUpdated({
                        ...profile,
                        brandName: res.supplier.brandName,
                        storeSlug: res.supplier.storeSlug,
                        store_slug: res.supplier.storeSlug,
                        phoneNumber: res.supplier.phone,
                        governorate: res.supplier.governorate,
                        storeConfig: res.supplier.storeConfig,
                      });
                    }
                  } catch {
                    // ignore
                  }
                }}
                brandName={brandName || profile.brandName}
                title="بوت إشعارات طلبات التوريد الفوري (تيليجرام الرسمي — مجاني 100%)"
                subtitle="استقبل رسالة فورية خلال ثانية فور وصول أي طلب توريد خامات (من متجرك أو من سوق الموردين) حتى لو المتصفح مغلق، ومعها زر مباشر لمراسلة الورشة على واتساب."
                compact
              />

              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWholesalePricesPublicly}
                  onChange={(e) => setShowWholesalePricesPublicly(e.target.checked)}
                  className="accent-[#EA580C] w-4 h-4"
                />
                <span>إظهار أسعار الجملة علناً لزوار المتجر</span>
              </label>
            </div>
          )}

          {tab === 'languages' && (
            <MultilingualContentStudio
              title="اللغات والشعار ثنائي اللغة لمتجرك"
              subtitle="أسعارك تُعرض تلقائياً بعملة بلدك وتتحول لعملة الزائر الدولي أوتوماتيكياً — تحكّم هنا في اللغات والشعار العربي/الإنجليزي"
              enabledLanguages={enabledLanguages}
              onChangeEnabledLanguages={setEnabledLanguages}
              defaultLanguage={defaultLanguage}
              onChangeDefaultLanguage={setDefaultLanguage}
              showCurrencies={false}
              showBilingualLogos={true}
              defaultLogoUrl={
                (profile as any)?.logo_url || profile.logoUrl || profile.logoBase64 || '/alshams_falcon_emblem.png'
              }
              logoArUrl={logoArUrl}
              logoEnUrl={logoEnUrl}
              onChangeLogoAr={setLogoArUrl}
              onChangeLogoEn={setLogoEnUrl}
              fields={[
                { key: 'brandName', labelAr: 'اسم متجر المورد', sourceArabicValue: brandName },
                { key: 'tagline', labelAr: 'جملة الترحيب', sourceArabicValue: tagline },
                {
                  key: 'description',
                  labelAr: 'وصف المتجر والتوريد',
                  sourceArabicValue: description,
                  multiline: true,
                },
                {
                  key: 'promoBannerText',
                  labelAr: 'نص الشريط الترويجي',
                  sourceArabicValue: promoBanner?.text || '',
                },
              ]}
              translations={translations}
              onChangeTranslations={setTranslations}
            />
          )}

          {tab === 'promotions' && (
            <div className="space-y-4">
              {/* 1. Animated Banner Studio for Supplier */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black flex items-center gap-1.5 text-[#C2410C] dark:text-amber-300">
                    <Megaphone className="w-4 h-4" />
                    <span>استوديو البانر الإعلاني المتحرك والثابت لمتجر المورد</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPromoBanner((prev) => ({ ...prev, enabled: !prev.enabled }))}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer border ${
                      promoBanner.enabled
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                  >
                    {promoBanner.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{promoBanner.enabled ? 'البانر ظاهر' : 'البانر مخفي'}</span>
                  </button>
                </div>

                {promoBanner.text?.trim() && (
                  <StorePromoBannerDisplay
                    banner={{ ...promoBanner, enabled: true }}
                    currencySymbol={currencySymbol}
                    coupons={richCoupons}
                    compactPreview={true}
                  />
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block font-bold mb-1">حركة البانر</label>
                    <select
                      value={promoBanner.motionMode || 'marquee'}
                      onChange={(e) => setPromoBanner((p) => ({ ...p, motionMode: e.target.value as any }))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    >
                      <option value="marquee">شريط متحرك مستمر</option>
                      <option value="slide">شرائح منزلقة</option>
                      <option value="vertical_ticker">طولي متتابع</option>
                      <option value="static">ثابت</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">الشكل</label>
                    <select
                      value={promoBanner.orientation || 'horizontal'}
                      onChange={(e) =>
                        setPromoBanner((p) => ({
                          ...p,
                          orientation: e.target.value as any,
                          direction: e.target.value === 'vertical' ? 'up' : 'rtl',
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    >
                      <option value="horizontal">عرضي أفقي</option>
                      <option value="vertical">طولي رأسي</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">الاتجاه</label>
                    <select
                      value={promoBanner.direction || 'rtl'}
                      onChange={(e) => setPromoBanner((p) => ({ ...p, direction: e.target.value as any }))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    >
                      <option value="rtl">من اليمين لليسار</option>
                      <option value="ltr">من الشمال لليمين</option>
                      <option value="up">من أسفل لأعلى</option>
                      <option value="down">من أعلى لأسفل</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">السرعة</label>
                    <select
                      value={promoBanner.speed || 'normal'}
                      onChange={(e) => setPromoBanner((p) => ({ ...p, speed: e.target.value as any }))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    >
                      <option value="slow">بطيئة</option>
                      <option value="normal">متوسطة</option>
                      <option value="fast">سريعة</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block font-bold mb-1">النص الرئيسي للبانر</label>
                    <input
                      type="text"
                      value={promoBanner.text}
                      onChange={(e) => setPromoBanner((p) => ({ ...p, text: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">لون البانر</label>
                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      {['#C2410C', '#0C1427', '#065F46', '#1E3A8A', '#BE123C'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setPromoBanner((p) => ({ ...p, bgColor: hex }))}
                          className={`w-6 h-6 rounded-lg border-2 cursor-pointer ${
                            promoBanner.bgColor === hex ? 'border-amber-400 scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newExtraMsg}
                    onChange={(e) => setNewExtraMsg(e.target.value)}
                    placeholder="أضف رسالة عرض إضافية للبانر..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newExtraMsg.trim();
                      if (!clean) return;
                      setPromoBanner((p) => ({
                        ...p,
                        extraMessages: [...(p.extraMessages || []), clean],
                      }));
                      setNewExtraMsg('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#EA580C] text-white font-black cursor-pointer shrink-0"
                  >
                    + سطر إضافي
                  </button>
                </div>

                {(promoBanner.extraMessages || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(promoBanner.extraMessages || []).map((m, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFE9DC] dark:bg-[#132040] text-[11px] font-bold"
                      >
                        <span>{m}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPromoBanner((p) => ({
                              ...p,
                              extraMessages: (p.extraMessages || []).filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block font-bold mb-1">شرط البانر</label>
                    <select
                      value={promoBanner.triggerType}
                      onChange={(e) => setPromoBanner((p) => ({ ...p, triggerType: e.target.value as any }))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
                    >
                      <option value="always">مستمر دائماً</option>
                      <option value="limited_time">لفترة محدودة ⏳</option>
                      <option value="min_order">لحد شراء معين</option>
                    </select>
                  </div>
                  {promoBanner.triggerType === 'limited_time' && (
                    <div>
                      <label className="block font-bold mb-1 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#EA580C]" />
                        <span>ينتهي في:</span>
                      </label>
                      <input
                        type="datetime-local"
                        value={promoBanner.endsAt ? promoBanner.endsAt.slice(0, 16) : ''}
                        onChange={(e) =>
                          setPromoBanner((p) => ({
                            ...p,
                            endsAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-mono text-[11px]"
                      />
                    </div>
                  )}
                  <label className="flex items-center gap-1.5 font-black cursor-pointer self-end py-2">
                    <input
                      type="checkbox"
                      checked={promoBanner.showActiveCouponsInBanner !== false}
                      onChange={(e) =>
                        setPromoBanner((p) => ({ ...p, showActiveCouponsInBanner: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#EA580C]"
                    />
                    <span>إظهار الأكواد داخل البانر</span>
                  </label>
                </div>
              </div>

              {/* 2. Shipping Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ملاحظات الشحن والتسليم</label>
                  <input
                    type="text"
                    value={shippingNote}
                    onChange={(e) => setShippingNote(e.target.value)}
                    placeholder="مثال: الشحن خلال ٢٤ ساعة لجميع المحافظات"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    شحن مجاني للطلبات فوق ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={freeShippingAbove}
                    onChange={(e) => setFreeShippingAbove(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono font-bold"
                  />
                </div>
              </div>

              {/* 3. Rich Multi-Coupon Studio */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                <div className="font-black flex items-center gap-1.5 text-[#C2410C] dark:text-amber-300">
                  <TicketPercent className="w-4 h-4" />
                  <span>أكواد وعروض متجر المورد المتعددة ({richCoupons.length} كود · بعملة {currencySymbol})</span>
                </div>

                <form onSubmit={handleAddCoupon} className="space-y-2 p-3 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={newCouponCode}
                      onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                      placeholder="كود الخصم (مثال: SUP15)"
                      className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono font-black uppercase"
                    />
                    <select
                      value={newCouponType}
                      onChange={(e) => setNewCouponType(e.target.value as MarketCouponType)}
                      className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-bold"
                    >
                      <option value="percent">خصم نسبة مئوية (%)</option>
                      <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                      <option value="free_shipping">شحن مجاني 🚚</option>
                      <option value="bogo">اشتري X + Y مجاناً 🎁</option>
                    </select>

                    {newCouponType === 'bogo' ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          min={1}
                          value={newCouponBuyQty}
                          onChange={(e) => setNewCouponBuyQty(e.target.value)}
                          placeholder="اشتري"
                          className="px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono font-black"
                        />
                        <input
                          type="number"
                          min={1}
                          value={newCouponFreeQty}
                          onChange={(e) => setNewCouponFreeQty(e.target.value)}
                          placeholder="مجاناً"
                          className="px-2.5 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono font-black"
                        />
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        disabled={newCouponType === 'free_shipping'}
                        value={newCouponType === 'free_shipping' ? '0' : newCouponVal}
                        onChange={(e) => setNewCouponVal(e.target.value)}
                        placeholder={newCouponType === 'percent' ? 'النسبة %' : `المبلغ (${currencySymbol})`}
                        className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono font-black disabled:opacity-50"
                      />
                    )}

                    <input
                      type="number"
                      min={0}
                      value={newCouponMin}
                      onChange={(e) => setNewCouponMin(e.target.value)}
                      placeholder={`حد أدنى (${currencySymbol})`}
                      className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <input
                      type="text"
                      value={newCouponDesc}
                      onChange={(e) => setNewCouponDesc(e.target.value)}
                      placeholder="وظيفة الكود (مثال: لطلبات الجملة)"
                      className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-bold"
                    />
                    <input
                      type="datetime-local"
                      value={newCouponEndsAt}
                      onChange={(e) => setNewCouponEndsAt(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] font-mono text-[11px]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newCouponShowInBanner}
                          onChange={(e) => setNewCouponShowInBanner(e.target.checked)}
                          className="accent-[#EA580C]"
                        />
                        <span>بالبانر</span>
                      </label>
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-xl bg-[#EA580C] text-white font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة كود</span>
                      </button>
                    </div>
                  </div>
                </form>

                {richCoupons.length > 0 && (
                  <div className="space-y-2">
                    {richCoupons.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-lg bg-[#0C1427] text-[#FBBF24] font-mono font-black">
                            {c.code}
                          </span>
                          <span className="font-black text-[#C2410C] dark:text-amber-300">
                            {c.type === 'free_shipping'
                              ? 'شحن مجاني 🚚'
                              : c.type === 'bogo'
                              ? `اشتري ${c.buyQty || 2} + ${c.freeQty || 1} مجاناً 🎁`
                              : c.type === 'fixed'
                              ? `خصم ${c.value} ${currencySymbol}`
                              : `خصم ${c.value}%`}
                          </span>
                          {c.minOrder && c.minOrder > 0 ? (
                            <span className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                              (حد أدنى {c.minOrder} {currencySymbol})
                            </span>
                          ) : null}
                          {c.description && (
                            <span className="text-[11px] font-bold">· {c.description}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setRichCoupons((prev) =>
                                prev.map((x) => (x.id === c.id ? { ...x, active: !x.active } : x))
                              )
                            }
                            className={`px-2 py-1 rounded-lg font-black text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                              c.active ? 'bg-amber-100 text-amber-900' : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {c.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{c.active ? 'إيقاف' : 'تفعيل'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRichCoupons((prev) => prev.filter((x) => x.id !== c.id))}
                            className="p-1.5 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'order' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center gap-2 font-bold text-[#475569] dark:text-[#CBD5E1]">
                <GripVertical className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span>اسحب أي خامة وأفلتها لترتيب ظهورها في متجر المورد العام (أو استخدم الأسهم على الموبايل)، ثم اضغط «حفظ التغييرات».</span>
              </div>

              {loadingCatalog ? (
                <div className="py-10 text-center font-bold text-[#475569]">جاري تحميل خامات متجرك...</div>
              ) : catalogItems.length === 0 ? (
                <div className="py-10 text-center space-y-2 rounded-2xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E]">
                  <Package className="w-8 h-8 mx-auto text-[#EA580C]/70" />
                  <p className="font-black">لا توجد خامات معروضة بمتجرك حالياً</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {catalogItems.map((it, idx) => {
                    const isDragging = draggedItemId === it.id;
                    const isOver = dragOverItemId === it.id && draggedItemId !== it.id;
                    return (
                      <div
                        key={it.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedItemId(it.id);
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', it.id);
                          } catch {}
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverItemId !== it.id) setDragOverItemId(it.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverItemId === it.id) setDragOverItemId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const srcId = draggedItemId || e.dataTransfer.getData('text/plain');
                          setDraggedItemId(null);
                          setDragOverItemId(null);
                          if (srcId && srcId !== it.id) handleReorderDrop(srcId, it.id);
                        }}
                        onDragEnd={() => {
                          setDraggedItemId(null);
                          setDragOverItemId(null);
                        }}
                        className={`p-3 rounded-2xl bg-white dark:bg-[#060B18] border flex items-center justify-between gap-2.5 cursor-grab active:cursor-grabbing transition ${
                          isDragging
                            ? 'opacity-60 border-[#EA580C] ring-2 ring-[#EA580C]'
                            : isOver
                            ? 'border-[#EA580C] ring-2 ring-[#EA580C]/50 bg-[#F5DFC6]/40 dark:bg-[#132040]'
                            : 'border-[#D4CCBC] dark:border-[#22355E]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GripVertical className="w-4 h-4 text-[#EA580C] shrink-0" />
                          <span className="w-6 h-6 rounded-lg bg-[#EFE9DC] dark:bg-[#132040] font-mono text-[11px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          {it.images?.[0] ? (
                            <img
                              src={it.images[0]}
                              alt={it.name}
                              className="w-10 h-10 rounded-xl object-cover border border-[#D4CCBC] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-[#EA580C]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-black truncate">{it.name}</p>
                            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] font-mono">
                              {it.retailPrice} {currencySymbol} / {it.unit}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveItemStep(it.id, -1)}
                            className="w-7 h-7 rounded-lg bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                            title="تقديم للأمام"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === catalogItems.length - 1}
                            onClick={() => handleMoveItemStep(it.id, 1)}
                            className="w-7 h-7 rounded-lg bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                            title="تأخير للخلف"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'qr' && (
            <div className="flex flex-col items-center text-center space-y-4 py-3">
              <div
                ref={qrWrapRef}
                className="p-4 rounded-2xl bg-white border border-[#D4CCBC] shadow-sm inline-block"
              >
                <QRCodeCanvas value={storeUrl} size={180} includeMargin />
              </div>

              <div className="w-full max-w-md space-y-2">
                <p className="font-bold text-[#475569] dark:text-[#94A3B8]">رابط متجرك المباشر:</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={storeUrl}
                    className="flex-1 px-3 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] font-mono text-[11px] text-left"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(storeUrl);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      } catch {}
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0C1427] text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadQr}
                className="px-4 py-2 rounded-xl bg-[#EA580C] text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تحميل صورة QR للطباعة</span>
              </button>
            </div>
          )}

          {tab === 'analytics' && (
            <StoreAnalyticsPanel
              role="supplier"
              storeSlug={effectiveSlug}
              storeTitle={brandName || profile.brandName || 'متجر المورد'}
              catalogItems={catalogItems.map((it) => ({
                id: String(it.id || ''),
                name: it.name || 'خامة توريد',
                price: Number(it.retailPrice || it.wholesalePrice || 0),
              }))}
              onCopyStoreUrl={async () => {
                try {
                  await navigator.clipboard.writeText(storeUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {}
              }}
            />
          )}
        </div>
      )}

      {/* Persistent Fixed Bottom Supplier Studio Dock (Matching Artisan Studio 1-for-1) */}
      <nav
        aria-label="أدوات استوديو متجر المورد"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF8]/95 dark:bg-[#0B1326]/95 backdrop-blur-md border-t border-[#D4CCBC] dark:border-[#1E2E52] px-1.5 pt-1.5 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-7 gap-1">
          {supplierDockItems.map((dock) => {
            const DockIcon = dock.icon;
            const isActive = tab === dock.id;
            return (
              <button
                key={dock.id}
                type="button"
                onClick={() => setTab(dock.id)}
                className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  isActive
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#EFE9DC] dark:hover:bg-[#132040]'
                }`}
              >
                <DockIcon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-black leading-none whitespace-nowrap">
                  {dock.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-Screen Unified Theme Store for Supplier */}
      <UnifiedThemeStoreModal
        isOpen={isThemeStoreOpen}
        onClose={() => setIsThemeStoreOpen(false)}
        activeThemeId={themePreset}
        initialOverrides={customThemeOverrides}
        storeName={brandName || profile.brandName || 'متجر المورد'}
        storeLogo={
          logoArUrl ||
          (profile as any)?.logo_url ||
          profile.logoUrl ||
          profile.logoBase64
        }
        currencySymbol={currencySymbol}
        previewProducts={catalogItems.slice(0, 8).map((it) => ({
          id: it.id,
          title: it.name,
          subtitle: it.description || `خامات توريد · ${it.unit}`,
          category: it.sectionId || 'خامات التوريد',
          price: Number(it.retailPrice || it.wholesalePrice || 0),
          image: it.images?.[0] || '/assets/theme-previews/leather-craft.jpg',
        }))}
        audience="supplier"
        onApplyTheme={async (chosenId, overrides) => {
          const ok = await handleSave(chosenId, overrides);
          if (ok) setIsThemeStoreOpen(false);
        }}
      />
    </div>
  );
};
