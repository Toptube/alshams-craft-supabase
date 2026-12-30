import React, { useState } from 'react';
import {
  ArtisanStoreConfig,
  ArtisanPortfolioGalleryItem,
} from '../../types/artisanStoreBuilder';
import {
  MarketCouponConfig,
  MarketCouponType,
  compressImageFileToDataUrl,
} from '../../types/marketplaceBuilder';
import { getCurrencyInfo } from '../../lib/currency';
import {
  Palette,
  Upload,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  Check,
  Tag,
  Megaphone,
  Clock,
  Sparkles,
  Image as ImageIcon,
  Pause,
  Play,
  Copy,
  Save,
  ExternalLink,
  Phone,
  MessageCircle,
  Globe,
  Gift,
  User,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react';
import { ArtisanContactDisplayMode } from '../../types/artisanStoreBuilder';
import {
  StorefrontThemeId,
  WORLD_STOREFRONT_THEMES_LIST,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { ThemeArchitectureThumbnail } from '../themes/ThemeArchitectureThumbnail';
import { StorePromoBannerDisplay } from './StorePromoBannerDisplay';
import { WhatsAppFreeAlertConfigCard } from '../common/WhatsAppFreeAlertConfigCard';
import { DualLandingHeroEditor } from '../common/DualLandingHeroEditor';
import {
  compressUploadAndReplaceMedia,
  deleteReplacedMediaIfStored,
} from '../../services/mediaStorageService';

interface ArtisanStorefrontBuilderPanelProps {
  mode: 'appearance' | 'promotions';
  config: ArtisanStoreConfig;
  saving: boolean;
  brandName?: string;
  artistName?: string;
  onChange: (next: ArtisanStoreConfig) => void;
  onSaveCloud: (next: ArtisanStoreConfig) => Promise<void> | void;
  onOpenPreview?: () => void;
  onPreviewTheme?: (themeId: StorefrontThemeId) => void;
  onOpenThemeStore?: () => void;
  onOpenPersonalProfile?: () => void;
}

export const ArtisanStorefrontBuilderPanel: React.FC<ArtisanStorefrontBuilderPanelProps> = ({
  mode,
  config,
  saving,
  brandName = 'متجر الورشة',
  artistName = 'فنان الشمساوية',
  onChange,
  onSaveCloud,
  onOpenPreview,
  onPreviewTheme,
  onOpenThemeStore,
  onOpenPersonalProfile,
}) => {
  const activeCurr = getCurrencyInfo(config.storeCurrency);
  const activeTheme = resolveStorefrontTheme(config.themePreset, config.customThemeOverrides);

  // Portfolio uploader temp state
  const [portTitle, setPortTitle] = useState('');
  const [portCaption, setPortCaption] = useState('');
  const [portAfterUrl, setPortAfterUrl] = useState('');
  const [portBeforeUrl, setPortBeforeUrl] = useState('');

  // Collapsible accordion state for contact channels & social links (auto-collapsed if already filled)
  const filledSocialCount = [
    config.socialLinks?.phone,
    config.socialLinks?.whatsapp,
    config.socialLinks?.facebook,
    config.socialLinks?.instagram,
    config.socialLinks?.tiktok,
    config.socialLinks?.youtube,
    config.socialLinks?.website,
  ].filter((v) => String(v || '').trim().length > 0).length;
  const [isContactsExpanded, setIsContactsExpanded] = useState<boolean>(() => filledSocialCount === 0);

  // Coupon creator state
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<MarketCouponType>('percent');
  const [newCouponVal, setNewCouponVal] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('0');
  const [newCouponBuyQty, setNewCouponBuyQty] = useState('2');
  const [newCouponFreeQty, setNewCouponFreeQty] = useState('1');
  const [newCouponDesc, setNewCouponDesc] = useState('');
  const [newCouponEndsAt, setNewCouponEndsAt] = useState('');
  const [newCouponShowInBanner, setNewCouponShowInBanner] = useState(true);
  const [newExtraBannerMsg, setNewExtraBannerMsg] = useState('');

  const handleUploadPortImg = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'after' | 'before'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const previousUrl = target === 'after' ? portAfterUrl : portBeforeUrl;
      const { url } = await compressUploadAndReplaceMedia(file, {
        previousUrl,
        folder: 'covers',
        filePrefix: `artisan_portfolio_${target}`,
        maxWidth: 1080,
        maxHeight: 1080,
        targetMaxKb: 85,
      });
      if (target === 'after') setPortAfterUrl(url);
      else setPortBeforeUrl(url);
    } catch {}
    e.target.value = '';
  };

  const handleAddPortfolioItem = () => {
    if (!portAfterUrl) return;
    const item: ArtisanPortfolioGalleryItem = {
      id: `port_${Date.now()}`,
      title: portTitle.trim() || 'عمل فني منفذ بالورشة',
      imageUrl: portAfterUrl,
      beforeImageUrl: portBeforeUrl || undefined,
      caption: portCaption.trim() || undefined,
    };
    const next: ArtisanStoreConfig = {
      ...config,
      showPortfolioGallery: true,
      portfolioItems: [...(config.portfolioItems || []), item].slice(0, 8),
    };
    onChange(next);
    setPortTitle('');
    setPortCaption('');
    setPortAfterUrl('');
    setPortBeforeUrl('');
  };

  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCouponCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) return;
    const exists = config.coupons.some((c) => c.code.toUpperCase() === cleanCode);
    if (exists) return;

    const val =
      newCouponType === 'free_shipping' || newCouponType === 'bogo'
        ? 0
        : Math.max(1, Number(newCouponVal) || 10);
    const created: MarketCouponConfig = {
      id: `wcpn_${Date.now()}`,
      code: cleanCode,
      type: newCouponType,
      value: val,
      minOrder: Math.max(0, Number(newCouponMin) || 0),
      buyQty: newCouponType === 'bogo' ? Math.max(1, parseInt(newCouponBuyQty, 10) || 2) : undefined,
      freeQty: newCouponType === 'bogo' ? Math.max(1, parseInt(newCouponFreeQty, 10) || 1) : undefined,
      currencyCode: activeCurr.code,
      endsAt: newCouponEndsAt ? new Date(newCouponEndsAt).toISOString() : undefined,
      showInBanner: newCouponShowInBanner,
      active: true,
      visible: true,
      description: newCouponDesc.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next: ArtisanStoreConfig = {
      ...config,
      couponsEnabled: true,
      coupons: [created, ...config.coupons],
    };
    onChange(next);
    onSaveCloud(next);
    setNewCouponCode('');
    setNewCouponDesc('');
    setNewCouponEndsAt('');
  };

  const renderToggleChip = (checked: boolean, onToggle: () => void, onText = 'ظاهر', offText = 'مخفي') => (
    <button
      type="button"
      onClick={onToggle}
      className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer border transition shrink-0 ${
        checked
          ? 'bg-emerald-600 text-white border-emerald-500'
          : 'bg-[#E9E2D4] dark:bg-[#132040] text-[#475569] dark:text-[#94A3B8] border-[#D4CCBC] dark:border-[#22355E]'
      }`}
    >
      {checked ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
      <span>{checked ? onText : offText}</span>
    </button>
  );

  if (mode === 'appearance') {
    return (
      <div className="p-4 sm:p-5 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y space-y-5 text-xs">
        {/* Action Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D4CCBC] dark:border-[#22355E]">
          <div>
            <h4 className="font-black text-sm text-[#C2410C] dark:text-amber-300">
              المظهر والسمة والهوية ومعرض الأعمال
            </h4>
            <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
              غيّر سمة متجرك من متجر السمات وعدّل غلافك وقصة ورشتك وروابط التواصل
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenPreview && (
              <button
                type="button"
                onClick={onOpenPreview}
                className="px-3.5 py-2 rounded-xl bg-[#0C1427] dark:bg-[#132040] text-[#FBBF24] border border-[#22355E] font-black flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>معاينة المتجر</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (filledSocialCount > 0) setIsContactsExpanded(false);
                onSaveCloud(config);
              }}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ التصميم ✓'}</span>
            </button>
          </div>
        </div>

        {/* 1. Active Theme Showcase + Full-Screen Theme Store Launcher */}
        <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-24 aspect-[16/10] rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] shrink-0">
              <ThemeArchitectureThumbnail theme={activeTheme} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black text-[#EA580C] dark:text-amber-400 block">
                السمة المختارة حالياً · {activeTheme.craftCategory}
              </span>
              <h5 className="text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                {activeTheme.nameAr}
              </h5>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                {activeTheme.architectureTagAr} — يمكنك التبديل بين {WORLD_STOREFRONT_THEMES_LIST.length} سمة احترافية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onOpenThemeStore) onOpenThemeStore();
              else if (onPreviewTheme) onPreviewTheme(activeTheme.id);
              else onOpenPreview?.();
            }}
            className="h-10 px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
          >
            <Palette className="w-4 h-4" />
            <span>فتح متجر السمات ({WORLD_STOREFRONT_THEMES_LIST.length})</span>
          </button>
        </div>

        {/* 2. Dual-Screen Landing Hero & Cover Studio (Desktop 16:9 + Mobile 9:16 + Drag Framing + Gallery Slideshow + YouTube Video) */}
        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-black text-xs">بطاقة الصفحة الشخصية والتعريف داخل المتجر</p>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                يمكنك إخفاؤها تماماً والاكتفاء بالواجهة الترحيبية أو المعرض المتحرك أو المنتجات مباشرة
              </p>
            </div>
            {renderToggleChip(
              config.showPersonalProfileInStore !== false,
              () =>
                onChange({
                  ...config,
                  showPersonalProfileInStore: config.showPersonalProfileInStore === false,
                }),
              'ظاهرة',
              'مخفية'
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E]">
            <label className="block font-black mb-1">نص الزر الرئيسي على واجهة المتجر الترحيبية</label>
            <input
              type="text"
              value={config.heroCtaText || ''}
              onChange={(e) => onChange({ ...config, heroCtaText: e.target.value })}
              placeholder="تصفح منتجات الورشة"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
            />
          </div>

          <DualLandingHeroEditor
            title="واجهة الترحيب وغلاف المتجر (صور / معرض متحرك / فيديو يوتيوب)"
            subtitle="ارفع صورة واحدة واضبطها بالسحب والإفلات، أو صورتين، أو اعرض معرض أعمالك متحرك، أو فيديو يوتيوب — تُضغط الصور تلقائياً لكيلوبايت خفيفة وتُحذف القديمة تلقائياً."
            storageFolder="covers"
            filePrefix="artisan_hero"
            value={{
              heroMediaMode: config.heroMediaMode || 'images',
              heroImageVisible: config.showCover !== false,
              heroShowTextAndButtons: config.heroShowTextAndButtons !== false,
              heroDesktopBg: config.coverUrl || '',
              heroMobileBg: config.mobileCoverUrl || '',
              heroDesktopFocalX: config.heroDesktopFocalX ?? 50,
              heroDesktopFocalY: config.heroDesktopFocalY ?? 50,
              heroMobileFocalX: config.heroMobileFocalX ?? 50,
              heroMobileFocalY: config.heroMobileFocalY ?? 50,
              heroDesktopFit: config.heroDesktopFit || 'cover',
              heroMobileFit: config.heroMobileFit || 'cover',
              heroYoutubeUrl: config.heroYoutubeUrl || '',
              heroYoutubeOrientation: config.heroYoutubeOrientation,
              heroImageOpacity:
                typeof config.heroImageOpacity === 'number' ? config.heroImageOpacity : 0.88,
              heroVerticalAlign: config.heroVerticalAlign || 'center',
              heroHorizontalAlign: config.heroHorizontalAlign || 'right',
              heroTextOffsetY: config.heroTextOffsetY || 0,
              heroTextOffsetX: config.heroTextOffsetX || 0,
              heroExtraButtons: config.heroExtraButtons || [],
            }}
            previewEyebrow={config.showCraftBadge ? config.craftBadge : undefined}
            previewTitle={brandName}
            previewSubtitle={config.showWelcomeMessage ? config.welcomeMessage : undefined}
            previewPrimaryCta={config.heroCtaText || 'تصفح منتجات الورشة'}
            accentBg={activeTheme.accentBg}
            accentInk={activeTheme.accentInk}
            galleryPreviewImages={(config.portfolioItems || [])
              .map((g) => g.imageUrl)
              .filter(Boolean)}
            onChange={(nextHero) => {
              const next: ArtisanStoreConfig = {
                ...config,
                heroMediaMode: nextHero.heroMediaMode || 'images',
                showCover: nextHero.heroImageVisible,
                heroShowTextAndButtons: nextHero.heroShowTextAndButtons !== false,
                coverUrl: nextHero.heroDesktopBg,
                mobileCoverUrl: nextHero.heroMobileBg,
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
              };
              onChange(next);
            }}
            onAutoCloudSync={async (nextHero) => {
              const next: ArtisanStoreConfig = {
                ...config,
                heroMediaMode: nextHero.heroMediaMode || 'images',
                showCover: nextHero.heroImageVisible,
                heroShowTextAndButtons: nextHero.heroShowTextAndButtons !== false,
                coverUrl: nextHero.heroDesktopBg,
                mobileCoverUrl: nextHero.heroMobileBg,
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
              };
              await onSaveCloud(next);
            }}
          />
        </div>

        {/* 3. Fully Editable & Toggleable Copy / Identity */}
        <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
          <h5 className="font-black flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#EA580C]" />
            <span>نصوص المتجر وقصة الفنان (تحكم كامل في كل كلمة + إظهار/إخفاء)</span>
          </h5>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black">رسالة الترحيب بالعملاء</label>
                {renderToggleChip(config.showWelcomeMessage, () =>
                  onChange({ ...config, showWelcomeMessage: !config.showWelcomeMessage })
                )}
              </div>
              <input
                type="text"
                value={config.welcomeMessage}
                onChange={(e) => onChange({ ...config, welcomeMessage: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black">شارة الحرفة / الجودة</label>
                {renderToggleChip(config.showCraftBadge, () =>
                  onChange({ ...config, showCraftBadge: !config.showCraftBadge })
                )}
              </div>
              <input
                type="text"
                value={config.craftBadge}
                onChange={(e) => onChange({ ...config, craftBadge: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>

            <div className="md:col-span-2 p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-black">قصة الفنان ونبذة عن الورشة</label>
                <div className="flex items-center gap-2">
                  {onOpenPersonalProfile && (
                    <button
                      type="button"
                      onClick={onOpenPersonalProfile}
                      className="px-2.5 py-1 rounded-lg bg-[#0C1427] dark:bg-[#132040] text-[#FBBF24] border border-[#22355E] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <User className="w-3 h-3" />
                      <span>فتح صفحتي الشخصية</span>
                    </button>
                  )}
                  {renderToggleChip(config.showArtistStory, () =>
                    onChange({ ...config, showArtistStory: !config.showArtistStory })
                  )}
                </div>
              </div>
              <textarea
                rows={2}
                value={config.artistStory}
                onChange={(e) => onChange({ ...config, artistStory: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium resize-none"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black">ساعات عمل الورشة</label>
                {renderToggleChip(config.showWorkingHours, () =>
                  onChange({ ...config, showWorkingHours: !config.showWorkingHours })
                )}
              </div>
              <input
                type="text"
                value={config.workingHours}
                onChange={(e) => onChange({ ...config, workingHours: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black">مدة التجهيز المعتادة</label>
                {renderToggleChip(config.showProductionTurnaround, () =>
                  onChange({ ...config, showProductionTurnaround: !config.showProductionTurnaround })
                )}
              </div>
              <input
                type="text"
                value={config.productionTurnaround}
                onChange={(e) => onChange({ ...config, productionTurnaround: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black">جملة التنفيذ الخاص (Custom Order)</label>
                {renderToggleChip(config.showCustomOrderBadge, () =>
                  onChange({ ...config, showCustomOrderBadge: !config.showCustomOrderBadge })
                )}
              </div>
              <input
                type="text"
                value={config.customOrderBadgeText}
                onChange={(e) => onChange({ ...config, customOrderBadgeText: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2">
              <span className="font-black">عناصر الترويسة والتواصل:</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ ...config, showPhoneButtons: !config.showPhoneButtons })}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    config.showPhoneButtons ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-white dark:bg-[#060B18]'
                  }`}
                >
                  أزرار التواصل {config.showPhoneButtons ? '✓' : '✕'}
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...config, showDeliveryBadge: !config.showDeliveryBadge })}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    config.showDeliveryBadge ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-white dark:bg-[#060B18]'
                  }`}
                >
                  جملة التوصيل {config.showDeliveryBadge ? '✓' : '✕'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3.5 Contact Channels, Social Links & Floating "تواصل معي" Bubble Dock (Collapsible Accordion) */}
        <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
          <button
            type="button"
            onClick={() => setIsContactsExpanded((prev) => !prev)}
            aria-expanded={isContactsExpanded}
            className="w-full flex items-center justify-between gap-2.5 text-right cursor-pointer"
          >
            <div className="min-w-0">
              <h5 className="font-black flex flex-wrap items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span>قنوات التواصل والروابط الاجتماعية + زر "تواصل معي" العائم</span>
                {filledSocialCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                    <CheckCircle2 className="w-3 h-3" />
                    مضبوط ({filledSocialCount})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EA580C]/15 text-[#C2410C] dark:text-amber-300 text-[10px] font-black">
                    بحاجة لإضافة أرقامك
                  </span>
                )}
              </h5>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-0.5">
                {!isContactsExpanded && filledSocialCount > 0
                  ? 'تم ضبط أرقام وروابط التواصل — اضغط هنا للفتح أو التعديل في أي وقت.'
                  : 'فعّل القنوات التي يظهر بها متجرك، واختر عرضها داخل زر «تواصل معي» العائم أو تذييل الصفحة.'}
              </p>
            </div>
            <span className="w-8 h-8 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white/80 dark:bg-[#0D162E] text-[#475569] dark:text-[#CBD5E1] flex items-center justify-center shrink-0">
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${isContactsExpanded ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {isContactsExpanded && (
            <div className="pt-3 border-t border-[#D4CCBC]/70 dark:border-[#22355E] space-y-3.5">
          {/* Display Mode & Floating Pouch Label */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">مكان ظهور قنوات التواصل للعميل</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'both' as ArtisanContactDisplayMode, label: 'التذييل + الجعبة العائمة ✨' },
                  { id: 'floating_bubble' as ArtisanContactDisplayMode, label: 'الجعبة العائمة فقط 🎈' },
                  { id: 'footer' as ArtisanContactDisplayMode, label: 'تذييل الصفحة فقط 📌' },
                ].map((opt) => {
                  const active = (config.socialLinks?.displayMode || 'floating_bubble') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          socialLinks: { ...config.socialLinks, displayMode: opt.id },
                        })
                      }
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-black cursor-pointer transition text-center ${
                        active
                          ? 'bg-[#EA580C] text-white border-[#C2410C] shadow-xs'
                          : 'bg-[#F2ECE1] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">عنوان الجعبة العائمة</label>
              <input
                type="text"
                value={config.socialLinks?.bubbleLabel ?? 'تواصل معي'}
                onChange={(e) =>
                  onChange({
                    ...config,
                    socialLinks: { ...config.socialLinks, bubbleLabel: e.target.value },
                  })
                }
                placeholder="تواصل معي"
                className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
              />
            </div>
          </div>

          {/* Individual Channel Rows */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              {
                key: 'phone' as const,
                toggleKey: 'showPhone' as const,
                label: 'رقم الهاتف المباشر',
                placeholder: '010XXXXXXXX',
                icon: Phone,
                dir: 'ltr' as const,
              },
              {
                key: 'whatsapp' as const,
                toggleKey: 'showWhatsapp' as const,
                label: 'رقم الواتساب',
                placeholder: '010XXXXXXXX',
                icon: MessageCircle,
                dir: 'ltr' as const,
              },
              {
                key: 'facebook' as const,
                toggleKey: 'showFacebook' as const,
                label: 'فيسبوك (رابط أو اسم الصفحة)',
                placeholder: 'https://facebook.com/...',
                icon: Globe,
                dir: 'ltr' as const,
              },
              {
                key: 'instagram' as const,
                toggleKey: 'showInstagram' as const,
                label: 'إنستجرام (رابط أو @username)',
                placeholder: '@workshop_art',
                icon: Globe,
                dir: 'ltr' as const,
              },
              {
                key: 'tiktok' as const,
                toggleKey: 'showTiktok' as const,
                label: 'تيك توك',
                placeholder: '@workshop_tiktok',
                icon: Globe,
                dir: 'ltr' as const,
              },
              {
                key: 'youtube' as const,
                toggleKey: 'showYoutube' as const,
                label: 'قناة يوتيوب',
                placeholder: 'https://youtube.com/...',
                icon: Globe,
                dir: 'ltr' as const,
              },
              {
                key: 'website' as const,
                toggleKey: 'showWebsite' as const,
                label: 'موقع إلكتروني / معرض خارجي',
                placeholder: 'https://...',
                icon: Globe,
                dir: 'ltr' as const,
              },
            ].map((field) => {
              const IconComp = field.icon;
              const isVisible = config.socialLinks?.[field.toggleKey] !== false;
              const val = config.socialLinks?.[field.key] || '';
              return (
                <div
                  key={field.key}
                  className={`p-2.5 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5 ${
                    field.key === 'website' ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-black flex items-center gap-1.5 text-[11px]">
                      <IconComp className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>{field.label}</span>
                    </label>
                    {renderToggleChip(isVisible, () =>
                      onChange({
                        ...config,
                        socialLinks: {
                          ...config.socialLinks,
                          [field.toggleKey]: !isVisible,
                        },
                      })
                    )}
                  </div>
                  <input
                    type="text"
                    dir={field.dir}
                    value={val}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        socialLinks: {
                          ...config.socialLinks,
                          [field.key]: e.target.value,
                        },
                      })
                    }
                    placeholder={field.placeholder}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono text-[11px] text-right"
                  />
                </div>
              );
            })}
          </div>

          {filledSocialCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsContactsExpanded(false)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>تم ضبط الروابط — طي القائمة</span>
              </button>
            </div>
          )}
            </div>
          )}
        </div>

        {/* 3.6 Independent Collapsible Telegram Order Alerts Card */}
        <WhatsAppFreeAlertConfigCard
          botToken={config.telegramBotToken || ''}
          chatId={config.telegramChatId || ''}
          onChangeTelegram={(nextToken, nextChatId) =>
            onChange({
              ...config,
              telegramBotToken: nextToken,
              telegramChatId: nextChatId,
            })
          }
          onAutoSaveTelegram={async (nextToken, nextChatId) => {
            const nextCfg = {
              ...config,
              telegramBotToken: nextToken,
              telegramChatId: nextChatId,
            };
            onChange(nextCfg);
            await onSaveCloud(nextCfg);
          }}
          brandName={brandName}
          compact
        />

        {/* 4. Before / After Portfolio Gallery */}
        <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-black flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#EA580C]" />
                <span>معرض الأعمال السابقة ولمسات التنفيذ (قبل / بعد)</span>
              </h5>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                يعرض تلقائياً أيضاً منشورات معرض الأعمال (الحد الأقصى ٦ منشورات) من صفحتك الشخصية.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onOpenPersonalProfile && (
                <button
                  type="button"
                  onClick={onOpenPersonalProfile}
                  className="px-2.5 py-1 rounded-lg bg-[#0C1427] dark:bg-[#132040] text-[#FBBF24] border border-[#22355E] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <User className="w-3 h-3" />
                  <span>منشورات صفحتي الشخصية (٦)</span>
                </button>
              )}
              {renderToggleChip(config.showPortfolioGallery, () =>
                onChange({ ...config, showPortfolioGallery: !config.showPortfolioGallery })
              )}
            </div>
          </div>

          <input
            type="text"
            value={config.portfolioTitle}
            onChange={(e) => onChange({ ...config, portfolioTitle: e.target.value })}
            placeholder="عنوان قسم معرض الأعمال"
            className="w-full px-3 py-1.5 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
          />

          {config.portfolioItems.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {config.portfolioItems.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-1.5 relative"
                >
                  <div className="grid grid-cols-2 gap-1 h-24 rounded-lg overflow-hidden">
                    {item.beforeImageUrl ? (
                      <img src={item.beforeImageUrl} alt="قبل" className="w-full h-full object-cover" />
                    ) : null}
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className={`w-full h-full object-cover ${!item.beforeImageUrl ? 'col-span-2' : ''}`}
                    />
                  </div>
                  <p className="font-black truncate text-[11px]">{item.title}</p>
                  {item.caption && <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] truncate">{item.caption}</p>}
                  <button
                    type="button"
                    onClick={async () => {
                      await Promise.all([
                        deleteReplacedMediaIfStored(item.imageUrl),
                        deleteReplacedMediaIfStored(item.beforeImageUrl),
                      ]);
                      const next = {
                        ...config,
                        portfolioItems: config.portfolioItems.filter((i) => i.id !== item.id),
                      };
                      onChange(next);
                      onSaveCloud(next);
                    }}
                    className="absolute top-3 left-3 w-6 h-6 rounded-lg bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add new showcase item */}
          <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-dashed border-[#D4CCBC] dark:border-[#22355E] space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={portTitle}
                onChange={(e) => setPortTitle(e.target.value)}
                placeholder="اسم العمل (مثال: ستارة مكرمية 3 متر)"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
              />
              <input
                type="text"
                value={portCaption}
                onChange={(e) => setPortCaption(e.target.value)}
                placeholder="وصف مختصر (مثال: تم التنفيذ لعميلة بالقاهرة)"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-medium"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold cursor-pointer">
                {portAfterUrl ? '✓ صورة العمل (بعد)' : '+ صورة العمل (بعد) *'}
                <input type="file" accept="image/*" onChange={(e) => handleUploadPortImg(e, 'after')} className="hidden" />
              </label>
              <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold cursor-pointer">
                {portBeforeUrl ? '✓ صورة (قبل) اختياري' : '+ صورة (قبل) اختياري'}
                <input type="file" accept="image/*" onChange={(e) => handleUploadPortImg(e, 'before')} className="hidden" />
              </label>
              <button
                type="button"
                disabled={!portAfterUrl}
                onClick={handleAddPortfolioItem}
                className="px-4 py-1.5 rounded-lg bg-[#EA580C] text-white font-black cursor-pointer disabled:opacity-40"
              >
                إضافة للمعرض
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Promotions & Store Coupons Mode
  return (
    <div className="p-4 sm:p-5 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D4CCBC] dark:border-[#22355E]">
        <div>
          <h4 className="font-black text-sm text-[#C2410C] dark:text-amber-300">
            البانر الإعلاني للمتجر وأكواد خصم الفنان
          </h4>
          <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
            أنشئ عروضاً لفترة محدودة أو خصماً عند الوصول لحد شراء معين + أكواد خصم يطبقها العميل في السلة
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSaveCloud(config)}
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'جاري الحفظ...' : 'حفظ العروض والأكواد ✓'}</span>
        </button>
      </div>

      {/* 1. Store Promo Banner Studio (Animated Marquee, Slide, Vertical, Direction, Speed, Multi-Messages & Live Preview) */}
      <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="font-black flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#EA580C]" />
            <span>استوديو البانر الإعلاني المتحرك والثابت لمتجرك</span>
          </h5>
          {renderToggleChip(
            config.promoBanner.enabled,
            () =>
              onChange({
                ...config,
                promoBanner: { ...config.promoBanner, enabled: !config.promoBanner.enabled },
              }),
            'البانر ظاهر',
            'البانر مخفي'
          )}
        </div>

        {/* Live Banner Preview */}
        {config.promoBanner.text?.trim() && (
          <div className="space-y-1">
            <span className="text-[10px] font-black text-[#475569] dark:text-[#94A3B8]">
              معاينة حية لشكل وحركة البانر كما يراه عميلك الآن:
            </span>
            <StorePromoBannerDisplay
              banner={{ ...config.promoBanner, enabled: true }}
              currencySymbol={activeCurr.symbol}
              coupons={config.coupons}
              compactPreview={true}
            />
          </div>
        )}

        {/* Motion, Orientation, Direction & Speed Controls */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E]">
          <div>
            <label className="block font-bold mb-1">حركة البانر</label>
            <select
              value={config.promoBanner.motionMode || 'marquee'}
              onChange={(e) =>
                onChange({
                  ...config,
                  promoBanner: { ...config.promoBanner, motionMode: e.target.value as any },
                })
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="marquee">شريط متحرك مستمر 🎞️</option>
              <option value="slide">شرائح منزلقة متتابعة ↔️</option>
              <option value="vertical_ticker">تبديل طولي متتابع ↕️</option>
              <option value="static">ثابت (يلف النص بالكامل) 📌</option>
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">شكل العرض</label>
            <select
              value={config.promoBanner.orientation || 'horizontal'}
              onChange={(e) => {
                const orient = e.target.value as 'horizontal' | 'vertical';
                onChange({
                  ...config,
                  promoBanner: {
                    ...config.promoBanner,
                    orientation: orient,
                    direction: orient === 'vertical' ? 'up' : 'rtl',
                  },
                });
              }}
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="horizontal">عرضي (شريط أفقي)</option>
              <option value="vertical">طولي (بطاقة رأسية)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">اتجاه الدخول / الحركة</label>
            <select
              value={config.promoBanner.direction || 'rtl'}
              onChange={(e) =>
                onChange({
                  ...config,
                  promoBanner: { ...config.promoBanner, direction: e.target.value as any },
                })
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="rtl">من اليمين لليسار ←</option>
              <option value="ltr">من الشمال لليمين →</option>
              <option value="up">من أسفل لأعلى ↑</option>
              <option value="down">من أعلى لأسفل ↓</option>
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">سرعة الحركة</label>
            <select
              value={config.promoBanner.speed || 'normal'}
              onChange={(e) =>
                onChange({
                  ...config,
                  promoBanner: { ...config.promoBanner, speed: e.target.value as any },
                })
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="slow">هادئة / بطيئة</option>
              <option value="normal">متوسطة (موصى به)</option>
              <option value="fast">سريعة</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block font-bold mb-1">شرط العرض</label>
            <select
              value={config.promoBanner.triggerType}
              onChange={(e) =>
                onChange({
                  ...config,
                  promoBanner: { ...config.promoBanner, triggerType: e.target.value as any },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="limited_time">عرض لفترة محدودة ⏳</option>
              <option value="min_order">عند الوصول لحد شراء معين 🛍️</option>
              <option value="always">إعلان مستمر في المتجر ✨</option>
            </select>
          </div>

          {config.promoBanner.triggerType === 'limited_time' && (
            <div>
              <label className="block font-bold mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>ينتهي العرض في:</span>
              </label>
              <input
                type="datetime-local"
                value={config.promoBanner.endsAt ? config.promoBanner.endsAt.slice(0, 16) : ''}
                onChange={(e) =>
                  onChange({
                    ...config,
                    promoBanner: {
                      ...config.promoBanner,
                      endsAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-mono text-[11px]"
              />
            </div>
          )}

          {config.promoBanner.triggerType === 'min_order' && (
            <div>
              <label className="block font-bold mb-1">حد الشراء ({activeCurr.symbol})</label>
              <input
                type="number"
                min={0}
                value={config.promoBanner.minOrderAmount || 0}
                onChange={(e) =>
                  onChange({
                    ...config,
                    promoBanner: {
                      ...config.promoBanner,
                      minOrderAmount: parseFloat(e.target.value) || 0,
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black"
              />
            </div>
          )}

          <div>
            <label className="block font-bold mb-1">لون البانر</label>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              {['#C2410C', '#0C1427', '#065F46', '#7C2D12', '#BE123C', '#1E3A8A'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      promoBanner: { ...config.promoBanner, bgColor: hex },
                    })
                  }
                  className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                    config.promoBanner.bgColor === hex ? 'border-amber-400 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block font-bold mb-1">النص التسويقي الرئيسي للبانر</label>
            <input
              type="text"
              value={config.promoBanner.text}
              onChange={(e) =>
                onChange({
                  ...config,
                  promoBanner: { ...config.promoBanner, text: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            />
          </div>

          {/* Multiple Extra Rotating Banner Messages */}
          <div className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-black text-[11px]">رسائل عروض إضافية في نفس البانر (تظهر بالتتابع):</label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.promoBanner.showActiveCouponsInBanner !== false}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      promoBanner: {
                        ...config.promoBanner,
                        showActiveCouponsInBanner: e.target.checked,
                      },
                    })
                  }
                  className="w-3.5 h-3.5 accent-[#EA580C]"
                />
                <span>إظهار الأكواد المفعلة داخل البانر (نسخ بضغطة)</span>
              </label>
            </div>
            {(config.promoBanner.extraMessages || []).length > 0 && (
              <div className="space-y-1.5">
                {(config.promoBanner.extraMessages || []).map((msg, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E]"
                  >
                    <span className="font-bold text-[11px] truncate">{msg}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          promoBanner: {
                            ...config.promoBanner,
                            extraMessages: (config.promoBanner.extraMessages || []).filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newExtraBannerMsg}
                onChange={(e) => setNewExtraBannerMsg(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = newExtraBannerMsg.trim();
                    if (!clean) return;
                    onChange({
                      ...config,
                      promoBanner: {
                        ...config.promoBanner,
                        extraMessages: [...(config.promoBanner.extraMessages || []), clean],
                      },
                    });
                    setNewExtraBannerMsg('');
                  }
                }}
                placeholder="أضف جملة عرض إضافية (مثال: شحن مجاني للطلبات فوق 1000 ج.م)..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newExtraBannerMsg.trim();
                  if (!clean) return;
                  onChange({
                    ...config,
                    promoBanner: {
                      ...config.promoBanner,
                      extraMessages: [...(config.promoBanner.extraMessages || []), clean],
                    },
                  });
                  setNewExtraBannerMsg('');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-black text-[11px] cursor-pointer shrink-0"
              >
                + إضافة سطر
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-bold">النص الفرعي الإضافي</label>
                {renderToggleChip(config.promoBanner.showSubText, () =>
                  onChange({
                    ...config,
                    promoBanner: {
                      ...config.promoBanner,
                      showSubText: !config.promoBanner.showSubText,
                    },
                  })
                )}
              </div>
              <input
                type="text"
                value={config.promoBanner.subText}
                onChange={(e) =>
                  onChange({
                    ...config,
                    promoBanner: { ...config.promoBanner, subText: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-bold">وسم الخصم المميز بالبانر</label>
                {renderToggleChip(config.promoBanner.showDiscountLabel, () =>
                  onChange({
                    ...config,
                    promoBanner: {
                      ...config.promoBanner,
                      showDiscountLabel: !config.promoBanner.showDiscountLabel,
                    },
                  })
                )}
              </div>
              <input
                type="text"
                value={config.promoBanner.discountLabel}
                onChange={(e) =>
                  onChange({
                    ...config,
                    promoBanner: { ...config.promoBanner, discountLabel: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-black"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 1.5 Workshop Automatic Bundle Deals ("اشتري X واحصل على خصم") */}
      <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="font-black flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#EA580C]" />
              <span>عروض الباقات التلقائية بالسلة (اشتري أكثر ووفّر)</span>
            </h5>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              عند تفعيل العرض، يُحسب الخصم تلقائياً في سلة العميل بمجرد شراء العدد المحدد من قطع ورشتك.
            </p>
          </div>
          {renderToggleChip(
            config.bundleDeal?.enabled ?? false,
            () =>
              onChange({
                ...config,
                bundleDeal: {
                  ...config.bundleDeal,
                  enabled: !(config.bundleDeal?.enabled ?? false),
                },
              }),
            'عرض الباقة مفعل',
            'عرض الباقة متوقف'
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block font-bold mb-1">الحد الأدنى لعدد القطع</label>
            <input
              type="number"
              min={2}
              max={20}
              value={config.bundleDeal?.minQuantity ?? 2}
              onChange={(e) =>
                onChange({
                  ...config,
                  bundleDeal: {
                    ...config.bundleDeal,
                    minQuantity: Math.max(2, parseInt(e.target.value, 10) || 2),
                  },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">نوع الخصم</label>
            <select
              value={config.bundleDeal?.discountType || 'percent'}
              onChange={(e) =>
                onChange({
                  ...config,
                  bundleDeal: {
                    ...config.bundleDeal,
                    discountType: e.target.value === 'fixed' ? 'fixed' : 'percent',
                  },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
            >
              <option value="percent">نسبة مئوية %</option>
              <option value="fixed">مبلغ ثابت بالجنيه (ج.م)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold mb-1">
              قيمة الخصم ({config.bundleDeal?.discountType === 'fixed' ? 'ج.م' : '%'})
            </label>
            <input
              type="number"
              min={0}
              max={config.bundleDeal?.discountType === 'fixed' ? 50000 : 80}
              value={config.bundleDeal?.discountValue ?? 10}
              onChange={(e) =>
                onChange({
                  ...config,
                  bundleDeal: {
                    ...config.bundleDeal,
                    discountValue: Math.max(0, parseFloat(e.target.value) || 0),
                  },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black"
            />
          </div>
        </div>

        <div>
          <label className="block font-bold mb-1">النص التحفيزي الظاهر فوق المنتجات وداخل السلة</label>
          <input
            type="text"
            value={
              config.bundleDeal?.label ??
              'عرض الباقة: اشترِ قطعتين أو أكثر واحصل على خصم إضافي تلقائي بالسلة'
            }
            onChange={(e) =>
              onChange({
                ...config,
                bundleDeal: {
                  ...config.bundleDeal,
                  label: e.target.value,
                },
              })
            }
            className="w-full px-3 py-2 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
          />
        </div>
      </div>

      {/* 2. Multi-Coupon & Multi-Offer Studio (Unlimited Codes with Full Options & Store Currency) */}
      <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="font-black flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#EA580C]" />
              <span>أكواد وعروض متجرك المتعددة ({config.coupons.length} كود · عملة المتجر: {activeCurr.symbol})</span>
            </h5>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              أضف أكثر من كود بوظائف مختلفة (خصم % · مبلغ ثابت بعملتك · شحن مجاني · اشتري X+Y مجاناً) وحدد شروط كل كود.
            </p>
          </div>
          {renderToggleChip(
            config.couponsEnabled,
            () => onChange({ ...config, couponsEnabled: !config.couponsEnabled }),
            'الأكواد مفعلة',
            'الأكواد موقوفة'
          )}
        </div>

        <form onSubmit={handleAddCoupon} className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div>
              <label className="block font-bold mb-1">كود الخصم *</label>
              <input
                type="text"
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                placeholder="مثال: SHAMS15"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black uppercase"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">نوع العرض / الكود</label>
              <select
                value={newCouponType}
                onChange={(e) => setNewCouponType(e.target.value as MarketCouponType)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
              >
                <option value="percent">خصم نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت ({activeCurr.symbol})</option>
                <option value="free_shipping">شحن مجاني 🚚</option>
                <option value="bogo">اشتري X وخد Y مجاناً 🎁</option>
              </select>
            </div>

            {newCouponType === 'bogo' ? (
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block font-bold mb-1">اشتري (عدد)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newCouponBuyQty}
                    onChange={(e) => setNewCouponBuyQty(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">مجاناً (عدد)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newCouponFreeQty}
                    onChange={(e) => setNewCouponFreeQty(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block font-bold mb-1">
                  القيمة ({newCouponType === 'percent' ? '%' : newCouponType === 'fixed' ? activeCurr.symbol : 'شحن مجاني'})
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={newCouponType === 'free_shipping'}
                  value={newCouponType === 'free_shipping' ? '0' : newCouponVal}
                  onChange={(e) => setNewCouponVal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black disabled:opacity-50"
                />
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">حد أدنى للطلب ({activeCurr.symbol})</label>
              <input
                type="number"
                min={0}
                value={newCouponMin}
                onChange={(e) => setNewCouponMin(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <div>
              <label className="block font-bold mb-1">وصف وظيفة الكود (اختياري)</label>
              <input
                type="text"
                value={newCouponDesc}
                onChange={(e) => setNewCouponDesc(e.target.value)}
                placeholder="مثال: خصم لعملاء الافتتاح أو للطلبات الجملة"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-bold"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">تاريخ انتهاء الكود (اتركه فارغاً لمفتوح)</label>
              <input
                type="datetime-local"
                value={newCouponEndsAt}
                onChange={(e) => setNewCouponEndsAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] font-mono text-[11px]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCouponShowInBanner}
                  onChange={(e) => setNewCouponShowInBanner(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#EA580C]"
                />
                <span>إظهار بالبانر</span>
              </label>

              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-black flex items-center justify-center gap-1 cursor-pointer h-[38px] shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة كود</span>
              </button>
            </div>
          </div>
        </form>

        {config.coupons.length === 0 ? (
          <p className="text-center py-4 text-[#475569] dark:text-[#94A3B8] font-bold">
            لا توجد أكواد خصم لمتجرك حتى الآن — أضف أول كود بالأعلى ليستخدمه عملاؤك في السلة.
          </p>
        ) : (
          <div className="space-y-2">
            {config.coupons.map((cpn) => (
              <div
                key={cpn.id}
                className="p-3 rounded-xl bg-[#F2ECE1] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-lg bg-[#0C1427] text-[#FBBF24] font-mono font-black">
                    {cpn.code}
                  </span>
                  <span className="font-black text-[#C2410C] dark:text-[#FBBF24]">
                    {cpn.type === 'free_shipping'
                      ? 'شحن مجاني 🚚'
                      : cpn.type === 'bogo'
                      ? `اشتري ${cpn.buyQty || 2} + ${cpn.freeQty || 1} مجاناً 🎁`
                      : cpn.type === 'percent'
                      ? `خصم ${cpn.value}%`
                      : `خصم ${cpn.value} ${activeCurr.symbol}`}
                  </span>
                  {cpn.minOrder && cpn.minOrder > 0 ? (
                    <span className="text-[11px] text-[#475569] dark:text-[#94A3B8] font-bold">
                      (حد أدنى {cpn.minOrder} {activeCurr.symbol})
                    </span>
                  ) : null}
                  {cpn.description && (
                    <span className="text-[11px] text-[#334155] dark:text-[#CBD5E1] font-bold">
                      · {cpn.description}
                    </span>
                  )}
                  {cpn.endsAt && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold">
                      حتى {new Date(cpn.endsAt).toLocaleDateString('ar-EG')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...config,
                        coupons: config.coupons.map((c) =>
                          c.id === cpn.id ? { ...c, showInBanner: c.showInBanner === false } : c
                        ),
                      };
                      onChange(next);
                      onSaveCloud(next);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                      cpn.showInBanner !== false
                        ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-white dark:bg-[#060B18] text-[#64748B] border-[#D4CCBC] dark:border-[#22355E]'
                    }`}
                    title="إظهار أو إخفاء الكود داخل البانر"
                  >
                    {cpn.showInBanner !== false ? 'بالبانر ✓' : 'مخفي بالبانر'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(cpn.code)}
                    className="p-1.5 rounded-lg bg-white dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] cursor-pointer"
                    title="نسخ الكود"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...config,
                        coupons: config.coupons.map((c) =>
                          c.id === cpn.id ? { ...c, active: !c.active } : c
                        ),
                      };
                      onChange(next);
                      onSaveCloud(next);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-black text-[11px] flex items-center gap-1 cursor-pointer ${
                      cpn.active ? 'bg-amber-100 text-amber-900' : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {cpn.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{cpn.active ? 'إيقاف' : 'تفعيل'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...config,
                        coupons: config.coupons.filter((c) => c.id !== cpn.id),
                      };
                      onChange(next);
                      onSaveCloud(next);
                    }}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    title="حذف الكود"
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
  );
};
