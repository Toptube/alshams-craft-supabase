import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile, SavedProductRecord, InvoiceRecord, OrderSourceType } from '../../types';
import { tenantStorage } from '../../db/dexieDB';
import {
  playSuccessSound,
  playAlertSound,
  playTapSound,
  playAddToCartSound,
} from '../../lib/sounds';
import { getTreasuryBalancesFromSupabase } from '../../db/supabaseService';
import { getCurrentWorkshopId, getCachedCurrentWorkshopId, pullProductsFromCloud } from '../../db/productsCloud';
import { supabase } from '../../lib/supabase';
import { QRCodeCanvas } from 'qrcode.react';
import { motion } from 'motion/react';
import {
  Store,
  QrCode,
  Share2,
  Copy,
  Printer,
  Download,
  ExternalLink,
  Package,
  Clock,
  Truck,
  CheckCircle2,
  RotateCcw,
  DollarSign,
  X,
  ArrowRight,
  Search,
  Sparkles,
  Eye,
  EyeOff,
  ShoppingBag,
  ShieldCheck,
  Palette,
  Megaphone,
  Edit3,
  PackageCheck,
  Coins,
  MessageCircle,
  CheckSquare,
  Square,
  Send,
  Radio,
  Plus,
  Calculator,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Globe,
  ChevronDown,
  Layers,
  Save,
  Sliders,
  BarChart3,
} from 'lucide-react';
import {
  addToCart,
  getCentralMarketplaceOrders,
  resolveOrderSource,
} from '../../services/marketplaceCartService';
import { getWorkshopCleanSlug, getWorkshopStoreUrl } from '../../utils/slugify';
import { AlShamsBrandLogo, useLandingBrandAssets } from '../brand/BrandAssets';
import {
  ArtisanStoreConfig,
  StorefrontSectionId,
  getStoredArtisanStoreConfig,
  saveStoredArtisanStoreConfig,
  saveArtisanStoreConfigCloud,
  resolveProductOfferPricing,
  seedArtisanSocialDefaults,
  DEFAULT_ARTISAN_STORY,
} from '../../types/artisanStoreBuilder';
import { compressImageFileToDataUrl } from '../../types/marketplaceBuilder';
import {
  compressUploadAndReplaceMedia,
  deleteReplacedMediaIfStored,
} from '../../services/mediaStorageService';
import { fetchMemberPersonalProfile } from '../../db/memberProfileService';
import { SUPPORTED_CURRENCIES, getCurrencyInfo, toEgpAmount } from '../../lib/currency';
import {
  publishProductToMarketplace,
  fetchPublicStorefrontBySlug,
  fetchWorkshopMarketplaceProducts,
  saveWorkshopStoreLayout,
  getLocalWorkshopStoreLayout,
} from '../../db/marketplaceCloud';
import { authedFetch as authedApiFetch } from '../../lib/apiClient';
import { flushProductSync } from '../../db/productsCloud';
import { markProductDirty } from '../../db/productSyncQueue';
import { ArtisanProductEditorModal } from './ArtisanProductEditorModal';
import { ArtisanStorefrontBuilderPanel } from './ArtisanStorefrontBuilderPanel';
import { PublicStorefrontView } from './PublicStorefrontView';
import { ThemePreviewDecisionBar } from './StorefrontThemeStudio';
import {
  StorefrontThemeId,
  WORLD_STOREFRONT_THEMES_LIST,
  normalizeStorefrontThemeId,
  resolveStorefrontTheme,
} from '../../lib/storefrontThemes';
import { DirectCatalogProductPage } from '../catalog/DirectCatalogProductModal';
import { ProductVideoThumbnail } from '../common/ProductVideoThumbnail';
import { getStoreProductStatus } from '../../lib/catalogStatus';
import { MultilingualContentStudio } from '../common/MultilingualContentStudio';
import { StoreVisualStudioCanvas } from './StoreVisualStudioCanvas';
import { UnifiedThemeStoreModal } from '../themes/UnifiedThemeStoreModal';
import { StoreAnalyticsPanel } from '../analytics/StoreAnalyticsPanel';

interface TreasuryAccountOption {
  id: string;
  name: string;
  balance: number;
}

export type BuilderTabId = 'studio' | 'products' | 'appearance' | 'promotions' | 'languages' | 'orders' | 'qr' | 'analytics';

interface ArtisanStorefrontModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  initialOrderId?: string;
  initialTab?: BuilderTabId;
  displayMode?: 'modal' | 'page_store' | 'page_orders';
  onOpenOrdersPage?: () => void;
  onOpenCalculatorForRecord?: (record: SavedProductRecord) => void;
  onOpenPersonalProfile?: () => void;
}

export const ArtisanStorefrontModal: React.FC<ArtisanStorefrontModalProps> = ({
  isOpen,
  onClose,
  profile,
  initialOrderId,
  initialTab = 'studio',
  displayMode = 'page_store',
  onOpenOrdersPage,
  onOpenCalculatorForRecord,
  onOpenPersonalProfile,
}) => {
  const [tenantId, setTenantId] = useState<string>(() => getCachedCurrentWorkshopId(profile));
  useEffect(() => {
    let active = true;
    const cached = getCachedCurrentWorkshopId(profile);
    if (cached && cached !== tenantId) setTenantId(cached);
    getCurrentWorkshopId(profile)
      .then((wid) => {
        if (active && wid && wid !== tenantId) setTenantId(wid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.id, profile.workshopId, profile.tenantId, (profile as any)?.ownerUid, profile.email]);
  const artisanSlug = getWorkshopCleanSlug(profile);
  const storeUrl = getWorkshopStoreUrl(profile);
  const brandAssets = useLandingBrandAssets();

  const isInlinePage = displayMode === 'page_store' || displayMode === 'page_orders';
  const isOrdersOnlyPage = displayMode === 'page_orders';
  const [activeTab, setActiveTab] = useState<BuilderTabId>(
    isOrdersOnlyPage || initialOrderId ? 'orders' : initialTab === 'orders' ? 'studio' : initialTab
  );
  const [products, setProducts] = useState<SavedProductRecord[]>([]);
  const [orders, setOrders] = useState<InvoiceRecord[]>([]);
  const [treasuries, setTreasuries] = useState<TreasuryAccountOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  // Storefront Builder Config (Themes, Currency, Identity, Promo Banner, Coupons, Portfolio)
  const [storeConfig, setStoreConfig] = useState<ArtisanStoreConfig>(() =>
    seedArtisanSocialDefaults(getStoredArtisanStoreConfig(tenantId), profile.phoneNumber)
  );
  const [savingConfig, setSavingConfig] = useState(false);
  const [isOwnerPreviewOpen, setIsOwnerPreviewOpen] = useState(false);
  const [previewThemeId, setPreviewThemeId] = useState<StorefrontThemeId | null>(null);
  const [isStudioMenuOpen, setIsStudioMenuOpen] = useState(false);
  const [isThemeStoreOpen, setIsThemeStoreOpen] = useState(false);
  const [uploadingStudioCover, setUploadingStudioCover] = useState(false);

  // Products filtering & editing
  const [prodSearch, setProdSearch] = useState('');
  const [prodVisibilityFilter, setProdVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [editingProduct, setEditingProduct] = useState<SavedProductRecord | null>(null);
  const [isDirectAddOpen, setIsDirectAddOpen] = useState(false);
  const [selectedMarketIds, setSelectedMarketIds] = useState<Set<string>>(new Set());
  const [exportingToMarket, setExportingToMarket] = useState(false);
  const [pendingAdminBanner, setPendingAdminBanner] = useState<string | null>(null);

  // Orders filtering & modals
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSourceFilter, setOrderSourceFilter] = useState<'all' | OrderSourceType>('all');
  const [collectingOrder, setCollectingOrder] = useState<InvoiceRecord | null>(null);
  const [selectedTreasuryId, setSelectedTreasuryId] = useState<string>('');
  const [collectionMethod, setCollectionMethod] = useState<'cash' | 'instapay' | 'vodafone_cash' | 'bank'>('instapay');

  const [returningOrder, setReturningOrder] = useState<InvoiceRecord | null>(null);
  const [returnType, setReturnType] = useState<'full' | 'partial'>('full');
  const [returnAmount, setReturnAmount] = useState<number>(0);
  const [returnReason, setReturnReason] = useState<string>('');
  const [returnRestock, setReturnRestock] = useState<boolean>(true);

  const [schedulingOrder, setSchedulingOrder] = useState<InvoiceRecord | null>(null);
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState<string>('');

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3800);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (isOrdersOnlyPage || initialOrderId) {
      setActiveTab('orders');
    } else if (initialTab && initialTab !== 'orders') {
      setActiveTab(initialTab);
    } else {
      setActiveTab('products');
    }
  }, [isOpen, initialTab, initialOrderId, isOrdersOnlyPage]);

  useEffect(() => {
    if (!isOpen || !tenantId) return;

    let isMounted = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const wid = (await getCurrentWorkshopId(profile)) || tenantId;
        if (wid && wid !== tenantId && isMounted) setTenantId(wid);
        let [prods, ords] = await Promise.all([
          tenantStorage.getProducts(wid),
          tenantStorage.getOrders(wid),
        ]);
        if (prods.length === 0 && wid) {
          const pulled = await pullProductsFromCloud(wid).catch(() => 0);
          if (pulled > 0) {
            prods = await tenantStorage.getProducts(wid);
          }
        }

        // Fetch server-persisted online orders for this workshop (if online & signed in)
        let remoteOrders: InvoiceRecord[] = [];
        try {
          if (typeof navigator === 'undefined' || navigator.onLine) {
            const headers: Record<string, string> = {};
            if (profile.email) headers['x-user-email'] = profile.email;
            try {
              const { data } = await supabase.auth.getSession();
              if (data?.session?.access_token) headers['Authorization'] = `Bearer ${data.session.access_token}`;
            } catch {}
            const res = await fetch(`/api/workshop/orders?workshopId=${encodeURIComponent(wid)}`, { headers });
            if (res.ok) {
              const json = await res.json();
              if (Array.isArray(json?.orders)) remoteOrders = json.orders;
            }
          }
        } catch {}

        // Merge local Dexie orders + central localStorage orders + server orders without duplicates
        const centralLocalOrders = getCentralMarketplaceOrders().filter(
          (o) => o.workshopId === wid || o.tenantId === wid
        );
        const orderMap = new Map<string, InvoiceRecord>();
        const pushOrder = (o: InvoiceRecord) => {
          if (!o || !o.id) return;
          const prev = orderMap.get(o.id);
          const merged: InvoiceRecord = {
            ...(prev || {}),
            ...o,
            invoiceNumber: o.invoiceNumber || (o as any).orderNumber || prev?.invoiceNumber || o.id.slice(-6),
            orderSource: resolveOrderSource(o.orderSource ? o : prev?.orderSource ? { ...o, orderSource: prev.orderSource } : o),
          };
          orderMap.set(o.id, merged);
        };
        centralLocalOrders.forEach(pushOrder);
        remoteOrders.forEach(pushOrder);
        (ords as InvoiceRecord[]).forEach(pushOrder);
        const mergedOrders = Array.from(orderMap.values()).sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        );

        // Hydrate store config from server if available, else local cache, and resolve live story from member_profiles
        let workingCfg = seedArtisanSocialDefaults(
          getStoredArtisanStoreConfig(wid),
          profile.phoneNumber
        );
        if (isMounted) setStoreConfig(workingCfg);
        try {
          const authCfgHeaders: Record<string, string> = {};
          if (profile.email) authCfgHeaders['x-user-email'] = profile.email;
          try {
            const { data } = await supabase.auth.getSession();
            if (data?.session?.access_token) {
              authCfgHeaders['Authorization'] = `Bearer ${data.session.access_token}`;
            }
          } catch {}
          const [ownerCfgRes, remoteStore, mpRes] = await Promise.all([
            fetch(`/api/store/config?workshopId=${encodeURIComponent(wid)}`, {
              headers: authCfgHeaders,
              cache: 'no-store',
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
            fetchPublicStorefrontBySlug(artisanSlug || wid).catch(() => null),
            fetchMemberPersonalProfile(wid, 'owner').catch(() => ({ success: false, profile: undefined })),
          ]);
          if (isMounted) {
            const ownerSc = ownerCfgRes?.storeConfig && typeof ownerCfgRes.storeConfig === 'object' ? ownerCfgRes.storeConfig : null;
            const publicSc = remoteStore?.workshop?.storeConfig && typeof remoteStore.workshop.storeConfig === 'object' ? remoteStore.workshop.storeConfig : null;
            if (ownerSc || publicSc) {
              workingCfg = seedArtisanSocialDefaults(
                { ...(publicSc || {}), ...(ownerSc || {}) },
                profile.phoneNumber
              );
            }
            const liveStory = (mpRes?.profile?.storyText || '').trim();
            const currentStory = (workingCfg.artistStory || '').trim();
            if (liveStory && (!currentStory || currentStory === DEFAULT_ARTISAN_STORY)) {
              workingCfg = { ...workingCfg, artistStory: liveStory };
            }
            const savedMerged = saveStoredArtisanStoreConfig(tenantId, workingCfg);
            setStoreConfig(savedMerged);
          }
        } catch {}

        let trs: TreasuryAccountOption[] = [];
        try {
          const supaRes = await getTreasuryBalancesFromSupabase(tenantId);
          if (supaRes?.data && supaRes.data.length > 0) {
            trs = supaRes.data.map((t: any) => ({
              id: t.id || t.name,
              name: t.name || 'خزينة',
              balance: Number(t.balance) || 0,
            }));
          } else {
            const safe = await tenantStorage.getSafeBalances(tenantId).catch(() => ({ mainSafe: 0, subSafe: 0 }));
            trs = [
              { id: 'main', name: 'الخزينة الرئيسية (كاش)', balance: safe.mainSafe || 0 },
              { id: 'sub', name: 'الخزينة الفرعية / المحافظ الإلكترونية', balance: safe.subSafe || 0 },
            ];
          }
        } catch {
          const safe = await tenantStorage.getSafeBalances(tenantId).catch(() => ({ mainSafe: 0, subSafe: 0 }));
          trs = [
            { id: 'main', name: 'الخزينة الرئيسية (كاش)', balance: safe.mainSafe || 0 },
            { id: 'sub', name: 'الخزينة الفرعية / المحافظ الإلكترونية', balance: safe.subSafe || 0 },
          ];
        }

        if (isMounted) {
          let hydratedProds = prods || [];
          // Sync latest Market approval status directly from cloud marketplace_products
          try {
            const remoteMkt = await fetchWorkshopMarketplaceProducts(tenantId);
            if (Array.isArray(remoteMkt) && remoteMkt.length > 0) {
              const mktMap = new Map(remoteMkt.map((r) => [r.id, r]));
              hydratedProds = hydratedProds.map((lp) => {
                const rp = mktMap.get(lp.id);
                if (!rp) return lp;
                const st = (rp.status === 'approved' || rp.status === 'rejected' ? rp.status : 'pending_approval') as 'approved' | 'rejected' | 'pending_approval';
                return {
                  ...lp,
                  inMarket: true,
                  marketStatus: st,
                  isMarketplaceApproved: st === 'approved',
                  rejectReason: rp.rejection_reason || rp.rejectionReason || lp.rejectReason,
                };
              });
            }
          } catch {}
          setProducts(hydratedProds);
          setOrders(mergedOrders);
          setTreasuries(trs);
          if (trs.length > 0) setSelectedTreasuryId(trs[0].id);

          if (initialOrderId) {
            setActiveTab('orders');
          }
        }
      } catch (err) {
        console.warn('Error loading store data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();
    const handleRefresh = () => loadData();
    const handleProfileSynced = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && typeof detail.storyText === 'string' && detail.storyText.trim()) {
        setStoreConfig((prev) => {
          const updated = { ...prev, artistStory: detail.storyText.trim() };
          saveStoredArtisanStoreConfig(tenantId, updated);
          return updated;
        });
      }
    };
    window.addEventListener('alshams:products-pulled', handleRefresh);
    window.addEventListener('alshams_products_changed', handleRefresh);
    window.addEventListener('alshams_new_order_received', handleRefresh);
    window.addEventListener('alshams_profile_synced', handleProfileSynced);
    return () => {
      isMounted = false;
      window.removeEventListener('alshams:products-pulled', handleRefresh);
      window.removeEventListener('alshams_products_changed', handleRefresh);
      window.removeEventListener('alshams_new_order_received', handleRefresh);
      window.removeEventListener('alshams_profile_synced', handleProfileSynced);
    };
  }, [isOpen, tenantId, initialOrderId, artisanSlug, profile.email, profile.phoneNumber]);

  const handleSaveStoreConfigCloud = async (nextCfg: ArtisanStoreConfig) => {
    setSavingConfig(true);
    try {
      const res = await saveArtisanStoreConfigCloud(tenantId, nextCfg, profile.email);
      setStoreConfig(res.config);
      if (res.cloudSynced) {
        playSuccessSound();
        showNotice('تمت المزامنة سحابياً ✅ — إعدادات متجرك ظاهرة للعملاء الآن!');
      } else {
        playAlertSound();
        showNotice(
          `محفوظ عندك فقط، جارٍ الإرسال تلقائياً...${res.error ? ` (${res.error})` : ''}`
        );
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCurrencyChange = async (newCode: string) => {
    const nextCfg: ArtisanStoreConfig = {
      ...storeConfig,
      storeCurrency: getCurrencyInfo(newCode).code,
    };
    setStoreConfig(nextCfg);
    saveStoredArtisanStoreConfig(tenantId, nextCfg);
    await handleSaveStoreConfigCloud(nextCfg);
  };

  const triggerPendingAdminBanner = () => {
    playAlertSound();
    setPendingAdminBanner('هذا المنتج في انتظار مراجعة الأدمن');
    setTimeout(() => setPendingAdminBanner(null), 3000);
  };

  const [resendingTgOrderId, setResendingTgOrderId] = useState<string | null>(null);

  const handleResendOrderToTelegram = async (orderId?: string) => {
    setResendingTgOrderId(orderId || '__all__');
    try {
      const res = await authedApiFetch('/api/workshop/orders/resend-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderId ? { orderId } : { catchUpAllUnsent: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success) {
        playSuccessSound();
        showNotice(
          orderId
            ? '📲 تم إرسال فاتورة الطلب إلى بوت التيليجرام بنجاح!'
            : Number(json.sentCount || 0) > 0
            ? `📲 تم إرسال (${json.sentCount}) طلب إلى بوت التيليجرام بنجاح!`
            : '✓ كل الطلبات الحديثة تم إرسالها للتيليجرام بالفعل.'
        );
      } else {
        playAlertSound();
        showNotice(json?.error || 'تأكد من تفعيل بوت التيليجرام من إعدادات المتجر أولاً.');
      }
    } catch {
      playAlertSound();
      showNotice('تعذر الاتصال ببوت التيليجرام حالياً.');
    } finally {
      setResendingTgOrderId(null);
    }
  };

  const handleSaveEditedProduct = async (
    updated: SavedProductRecord,
    options?: { publishToMarket?: boolean; reSubmitForApproval?: boolean }
  ) => {
    const syncedPrice = Number(updated.storePrice || updated.retailPrice || 0);
    const normalizedUpdated: SavedProductRecord = {
      ...updated,
      storePrice: syncedPrice > 0 ? syncedPrice : updated.storePrice,
      retailPrice: syncedPrice > 0 ? syncedPrice : updated.retailPrice,
      updatedAt: Date.now(),
    };

    await tenantStorage.mutateProduct(normalizedUpdated);
    setProducts((prev) => prev.map((p) => (p.id === normalizedUpdated.id ? normalizedUpdated : p)));
    window.dispatchEvent(new CustomEvent('alshams_products_changed', { detail: { tenantId } }));

    if (tenantId) {
      markProductDirty(tenantId, normalizedUpdated.id);
      flushProductSync(tenantId).catch(() => {});
    }

    const shouldSyncCloud =
      Boolean(options?.publishToMarket) ||
      Boolean(normalizedUpdated.inMarket) ||
      normalizedUpdated.inStore !== false;

    if (shouldSyncCloud) {
      const pubRes = await publishProductToMarketplace(normalizedUpdated, profile, {
        reSubmitForApproval:
          Boolean(options?.reSubmitForApproval) && !normalizedUpdated.isMarketplaceApproved,
      }).catch(() => null);
      if (pubRes) {
        const finalStatus =
          pubRes.status ||
          (normalizedUpdated.isMarketplaceApproved ? 'approved' : normalizedUpdated.marketStatus || 'pending_approval');
        const syncedRec: SavedProductRecord = {
          ...normalizedUpdated,
          inMarket: Boolean(options?.publishToMarket || normalizedUpdated.inMarket),
          marketStatus: finalStatus,
          isMarketplaceApproved: finalStatus === 'approved',
        };
        await tenantStorage.mutateProduct(syncedRec);
        setProducts((prev) => prev.map((p) => (p.id === syncedRec.id ? syncedRec : p)));
      }
      if (pubRes?.cloudSynced) {
        playSuccessSound();
        showNotice(
          `تمت المزامنة سحابياً ✅ — تعديلات "${normalizedUpdated.productName}" ظاهرة للعملاء الآن!`
        );
      } else {
        playAlertSound();
        showNotice(
          `محفوظ عندك فقط، جارٍ الإرسال تلقائياً...${pubRes?.error ? ` (${pubRes.error})` : ''}`
        );
      }
    } else {
      playSuccessSound();
      showNotice(`✓ تم حفظ تعديلات "${normalizedUpdated.productName}" في الكتالوج بنجاح.`);
    }
  };

  const handleBulkExportToMarket = async (targetProducts: SavedProductRecord[]) => {
    if (targetProducts.length === 0) return;
    setExportingToMarket(true);
    try {
      const updatedMap = new Map<string, SavedProductRecord>();
      for (const p of targetProducts) {
        const nextRec: SavedProductRecord = {
          ...p,
          isCatalogVisible: true,
          inStore: true,
          isPublishedInStore: true,
          inMarket: true,
          marketStatus: 'pending_approval',
          isMarketplaceApproved: false,
          updatedAt: Date.now(),
        };
        await tenantStorage.mutateProduct(nextRec);
        const pubRes = await publishProductToMarketplace(nextRec, profile, {
          reSubmitForApproval: true,
        }).catch(() => null);
        const resolvedStatus = pubRes?.status === 'approved' ? 'approved' : 'pending_approval';
        const finalRec: SavedProductRecord = {
          ...nextRec,
          marketStatus: resolvedStatus,
          isMarketplaceApproved: resolvedStatus === 'approved',
        };
        if (resolvedStatus !== 'pending_approval') {
          await tenantStorage.mutateProduct(finalRec);
        }
        updatedMap.set(p.id, finalRec);
      }
      setProducts((prev) => prev.map((p) => updatedMap.get(p.id) || p));
      setSelectedMarketIds(new Set());
      window.dispatchEvent(new CustomEvent('alshams_products_changed', { detail: { tenantId } }));
      playSuccessSound();
      showNotice(`✓ تم إرسال (${targetProducts.length}) منتج لمراجعة الأدمن تمهيداً للعرض في سوق الشمساوية`);
    } finally {
      setExportingToMarket(false);
    }
  };

  const handleToggleProductVisibility = async (p: SavedProductRecord) => {
    playTapSound();
    const currentlyVisible = p.inStore !== false && p.isPublishedInStore !== false;
    const nextVisible = !currentlyVisible;
    const updated: SavedProductRecord = {
      ...p,
      inStore: nextVisible,
      isPublishedInStore: nextVisible,
      updatedAt: Date.now(),
    };
    await tenantStorage.mutateProduct(updated);
    setProducts((prev) => prev.map((item) => (item.id === p.id ? updated : item)));
    if (p.inMarket) {
      await publishProductToMarketplace(updated, profile).catch(() => {});
    }
    playSuccessSound();
    showNotice(
      nextVisible
        ? `✓ تم إظهار "${p.productName}" في المتجر`
        : `✓ تم إخفاء "${p.productName}" مؤقتاً من واجهة المتجر`
    );
  };

  // Helper to sync order lifecycle updates to server when online
  const syncWorkshopOrderStatus = async (orderId: string, status: string, deliveryDate?: string) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (profile.email) headers['x-user-email'] = profile.email;
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) headers['Authorization'] = `Bearer ${data.session.access_token}`;
      } catch {}
      await fetch(`/api/workshop/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status, deliveryDate }),
      });
    } catch {}
  };

  // Copy Store Link
  const handleCopyStoreLink = () => {
    playTapSound();
    navigator.clipboard.writeText(storeUrl);
    playSuccessSound();
    showNotice('✓ تم نسخ رابط متجرك المباشر للمشاركة مع الزبائن!');
  };

  // WhatsApp Share Store Link
  const handleShareStoreWhatsApp = () => {
    playTapSound();
    const text = `أهلاً بحضرتك في متجر "${profile.brandName || profile.artistName}" على منظومة الشمساوية ☀️\nاستعرض كافة منتجاتنا ومشغولاتنا اليدوية المصنوعة بحب وعناية، واطلب قطعتك المخصصة بضمان الجودة الحرفية من هنا:\n${storeUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Download Pure QR Code Canvas
  const handleDownloadQR = () => {
    playTapSound();
    const qrCanvas = document.getElementById('workshop-qr-canvas') as HTMLCanvasElement;
    if (!qrCanvas) return;
    try {
      const link = document.createElement('a');
      link.download = `QR_Store_${artisanSlug}.png`;
      link.href = qrCanvas.toDataURL('image/png', 1.0);
      link.click();
      playSuccessSound();
      showNotice('✓ تم تنزيل كود QR بدقة فائقة!');
    } catch {
      showNotice('تعذر تنزيل كود QR.');
    }
  };

  // High-Resolution Printable Workshop Poster (1200 x 1600)
  const handleDownloadHighResPoster = () => {
    playTapSound();
    const qrCanvas = document.getElementById('workshop-qr-canvas') as HTMLCanvasElement;
    if (!qrCanvas) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#060B18';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 16;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      ctx.strokeRect(54, 54, canvas.width - 108, canvas.height - 108);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 36px Cairo, sans-serif';
      ctx.fillText('☀️ عائلة الشمساوية للفنون اليدوية', 600, 160);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 64px Cairo, sans-serif';
      ctx.fillText(profile.brandName || profile.artistName || 'ورشة فنية', 600, 270);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 32px Cairo, sans-serif';
      ctx.fillText('أرقى المشغولات اليدوية والديكورات الحرفية الفاخرة', 600, 340);

      ctx.fillStyle = '#FFFFFF';
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(260, 430, 680, 720, 32);
        ctx.fill();
      } else {
        ctx.fillRect(260, 430, 680, 720);
      }

      ctx.drawImage(qrCanvas, 320, 480, 560, 560);

      ctx.fillStyle = '#0C1427';
      ctx.font = 'bold 28px Cairo, sans-serif';
      ctx.fillText('امسح الكود بكاميرا الموبايل لزيارة المتجر والطلب', 600, 1090);

      ctx.fillStyle = '#D97706';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(storeUrl, 600, 1130);

      ctx.fillStyle = '#10B981';
      ctx.font = 'bold 34px Cairo, sans-serif';
      ctx.fillText('🛡️ مشغولات يدوية أصلية 100% بضمان الجودة العالية', 600, 1300);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 24px Cairo, sans-serif';
      ctx.fillText('شحن وتوصيل آمن لكافة المحافظات • فحص واستلام بأعلى معايير الجودة', 600, 1360);

      const link = document.createElement('a');
      link.download = `بوستر_متجر_${artisanSlug}_عالي_الدقة.png`;
      link.href = canvas.toDataURL('image/png', 1.0);
      link.click();
      playSuccessSound();
      showNotice('✓ تم تنزيل بوستر الورشة عالي الدقة للطباعة بنجاح!');
    } catch {
      showNotice('تعذر توليد البوستر.');
    }
  };

  // Quick Add To Cart (always converts to EGP for unified cart accounting)
  const handleQuickAddToCart = (p: SavedProductRecord) => {
    playAddToCartSound();
    const resolved = resolveProductOfferPricing(p, p.sizeVariants?.[0]?.label, 'EGP', false);
    addToCart({
      id: `cart_${p.id}_${Date.now()}`,
      productId: p.id,
      productName: p.productName,
      imageUrl: p.imageUrl || '',
      workshopId: tenantId,
      artistName: profile.brandName || profile.artistName || 'ورشة الشمساوية',
      quantity: 1,
      price: resolved.egpFinalPrice || toEgpAmount(p.storePrice || p.retailPrice || 0, storeConfig.storeCurrency),
      craftName: p.category || 'مشغولة يدوية',
      selectedSize: p.sizeVariants?.[0]?.label,
      isFreeShipping: resolved.isFreeShipping,
    });
    showNotice(`✓ تمت إضافة "${p.productName}" إلى سلة المتجر بنجاح`);
  };

  const handlePrintPoster = () => {
    window.print();
  };

  // Order Lifecycle 1: Start Execution -> Set Delivery Date
  const handleConfirmSchedule = async () => {
    if (!schedulingOrder || !scheduledDeliveryDate) return;
    try {
      const updated: InvoiceRecord = {
        ...schedulingOrder,
        status: 'in_progress',
        deliveryDate: scheduledDeliveryDate,
        updatedAt: Date.now(),
      };
      (updated as any).dueDate = scheduledDeliveryDate;
      await tenantStorage.recordSalesOrder(updated);
      await syncWorkshopOrderStatus(updated.id, 'in_progress', scheduledDeliveryDate);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setSchedulingOrder(null);
      playSuccessSound();
      showNotice(`✓ تم بدء تجهيز الأوردر #${updated.invoiceNumber} وموعد التسليم: ${scheduledDeliveryDate}`);
    } catch (err: any) {
      showNotice('تعذر تحديث الأوردر: ' + err.message);
    }
  };

  // Order Lifecycle 1.5: Confirm Receipt of 33% Deposit directly from Store Orders
  const handleConfirmOrderDeposit = async (order: InvoiceRecord) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (profile.email) headers['x-user-email'] = profile.email;
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) headers['Authorization'] = `Bearer ${data.session.access_token}`;
      } catch {}

      const res = await fetch('/api/marketplace/orders/verify-deposit', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: order.id,
          orderNumber: order.invoiceNumber,
          confirmByArtisan: true,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showNotice(json?.error || 'تعذر تأكيد استلام العربون حالياً');
        playAlertSound();
        return;
      }

      const verifiedPaid = Number(json.depositPaid ?? order.requiredDepositAmount ?? order.advancePaymentAmount ?? 0);
      const verifiedRem = Number(json.remainingAmount ?? Math.max(0, (order.finalTotal || 0) - verifiedPaid));
      const updated: InvoiceRecord = {
        ...order,
        paidAmount: verifiedPaid,
        remainingAmount: verifiedRem,
        advancePaymentConfirmed: true,
        status: 'confirmed',
        marketplaceStatus: 'in_production',
        updatedAt: Date.now(),
      };
      await tenantStorage.recordSalesOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      playSuccessSound();
      showNotice(
        `✅ تم تأكيد استلام العربون (${verifiedPaid} ${profile.currencySymbol || 'ج.م'}) للطلب #${updated.invoiceNumber} — المتبقي: ${verifiedRem} ${profile.currencySymbol || 'ج.م'}`
      );
    } catch {
      showNotice('تعذر تأكيد العربون حالياً، يرجى المحاولة مرة أخرى');
      playAlertSound();
    }
  };

  // Order Lifecycle 2: Mark Packed ("تم التجهيز والتغليف")
  const handleMarkPacked = async (order: InvoiceRecord) => {
    try {
      const updated: InvoiceRecord = {
        ...order,
        status: 'packed',
        updatedAt: Date.now(),
      };
      await tenantStorage.recordSalesOrder(updated);
      await syncWorkshopOrderStatus(updated.id, 'packed');
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      playSuccessSound();
      showNotice(`✓ الأوردر #${updated.invoiceNumber} جاهز ومغلف للشحن!`);
    } catch (err: any) {
      showNotice('تعذر تحديث الأوردر: ' + err.message);
    }
  };

  // Order Lifecycle 3: Shipping -> Update Status + WhatsApp if client data is NOT hidden
  const handleStartShipping = async (order: InvoiceRecord) => {
    const remaining = Math.max(0, (order.finalTotal || 0) - (order.paidAmount || 0));
    const itemNames = order.items?.map((i) => i.productName).join(' + ') || 'مشغولات هاند ميد';
    const waText =
      `أهلاً بحضرتك يا فندم! 🌸\n` +
      `بنفرحك إن أوردرك رقم #${order.invoiceNumber} (${itemNames}) من ورشة "${profile.brandName || profile.artistName}" تم تجهيزه بحب وعناية وهو الآن في طريقه إليك مع مندوب الشحن! 🚚✨\n\n` +
      `💰 تفاصيل الفاتورة:\n` +
      `- إجمالي الحساب: ${order.finalTotal} ${profile.currencySymbol || 'ج.م'}\n` +
      `- المدفوع مقدماً (العربون): ${order.paidAmount || 0} ${profile.currencySymbol || 'ج.م'}\n` +
      `- المتبقي عند الاستلام: ${remaining} ${profile.currencySymbol || 'ج.م'}\n\n` +
      `شرفتنا ونورت عيلة الشمساوية، ونتمنى تعجبك المشغولة! ☀️`;

    try {
      const updated: InvoiceRecord = {
        ...order,
        status: 'shipped',
        updatedAt: Date.now(),
      };
      await tenantStorage.recordSalesOrder(updated);
      await syncWorkshopOrderStatus(updated.id, 'shipped');
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      playSuccessSound();
      showNotice(
        order.isClientDataHiddenFromArtisan
          ? '✓ تم تحويل الأوردر إلى [جاري الشحن] — سيتم الإشعار عبر فريق الشحن المركزي'
          : '✓ تم تحديث حالة الأوردر إلى [جاري الشحن] وفتح رسالة الواتساب للعميل'
      );
    } catch {}

    if (!order.isClientDataHiddenFromArtisan) {
      const clientPhone = (order.customerPhone || '').replace(/\D/g, '');
      const waUrl = clientPhone
        ? `https://wa.me/${clientPhone}?text=${encodeURIComponent(waText)}`
        : `https://wa.me/?text=${encodeURIComponent(waText)}`;
      window.open(waUrl, '_blank');
    }
  };

  // Automated 1-Click WhatsApp Order Stage Notification (Strictly disabled when client data is hidden)
  const handleNotifyCustomerStageWhatsApp = (
    order: InvoiceRecord,
    stage: 'in_progress' | 'packed' | 'shipped' | 'delivered'
  ) => {
    if (order.isClientDataHiddenFromArtisan) return;
    playTapSound();
    const workshopBrand = profile.brandName || profile.artistName || 'ورشة الشمساوية';
    const remaining = Math.max(0, (order.finalTotal || 0) - (order.paidAmount || 0));
    const itemNames = order.items?.map((i) => i.productName).join(' + ') || 'مشغولة يدوية';
    const currSym = profile.currencySymbol || 'ج.م';

    let message = '';
    if (stage === 'in_progress') {
      message =
        `أهلاً بحضرتك يا ${order.customerName || 'فندم'} 🌸\n` +
        `نحب نبشرك إننا بدأنا بالفعل تنفيذ طلبك رقم #${order.invoiceNumber} (${itemNames}) داخل ورشة "${workshopBrand}".\n` +
        (order.deliveryDate || order.targetDeliveryDate
          ? `📅 الموعد المتوقع للانتهاء: ${order.deliveryDate || order.targetDeliveryDate}\n`
          : '') +
        `بنشكرك على ثقتك وبنتمنى القطعة تعجبك جداً! ☀️`;
    } else if (stage === 'packed') {
      message =
        `مساء الخير يا ${order.customerName || 'فندم'} ✨\n` +
        `طلبك رقم #${order.invoiceNumber} (${itemNames}) من ورشة "${workshopBrand}" خلص تماماً وتم تغليفه بعناية وجاهز الآن لمرحلة الشحن! 📦💛`;
    } else if (stage === 'shipped') {
      message =
        `أهلاً بحضرتك يا ${order.customerName || 'فندم'} 🚚✨\n` +
        `طلبك رقم #${order.invoiceNumber} (${itemNames}) من ورشة "${workshopBrand}" خرج الآن مع شركة الشحن وفي طريقه لحضرتك!\n` +
        `💰 المتبقي عند الاستلام: ${remaining} ${currSym}\n` +
        `شكراً لاختيارك عائلة الشمساوية ☀️`;
    } else {
      message =
        `أهلاً بحضرتك يا ${order.customerName || 'فندم'} 🌿\n` +
        `سعداء جداً بوصول طلبك رقم #${order.invoiceNumber} من ورشة "${workshopBrand}"!\n` +
        `نتمنى القطعة تنور بيتك وتنال إعجابك، ويشرفنا رأيك أو مشاركة صورة للقطعة في أي وقت 🌟`;
    }

    const rawDigits = (order.customerPhone || '').replace(/\D/g, '');
    if (!rawDigits) return;
    const intlPhone = rawDigits.startsWith('0') ? `2${rawDigits}` : rawDigits;
    window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`, '_blank');
    showNotice(`✓ تم فتح إشعار واتساب لمرحلة الطلب للعميل #${order.invoiceNumber}`);
  };

  // Order Lifecycle 4: Collect Remaining -> Deposit into Treasury
  const handleConfirmCollection = async () => {
    if (!collectingOrder) return;
    const remaining = Math.max(0, (collectingOrder.finalTotal || 0) - (collectingOrder.paidAmount || 0));

    try {
      const updated: InvoiceRecord = {
        ...collectingOrder,
        status: 'delivered',
        paidAmount: collectingOrder.finalTotal,
        paymentStatus: 'paid',
        updatedAt: Date.now(),
      };
      await tenantStorage.recordSalesOrder(updated);
      await syncWorkshopOrderStatus(updated.id, 'delivered');
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));

      if (remaining > 0 && selectedTreasuryId) {
        await tenantStorage.recordSafeTransaction({
          id: 'tx_col_' + Date.now(),
          tenantId,
          workshopId: tenantId,
          type: 'deposit',
          safeType: selectedTreasuryId === 'sub' ? 'sub' : 'main',
          amount: remaining,
          balanceAfter: 0,
          date: new Date().toISOString(),
          notes: `تحصيل باقي فاتورة أوردر متجر #${collectingOrder.invoiceNumber} via ${collectionMethod}`,
          createdAt: Date.now(),
          createdBy: profile.artistName || 'artisan',
          referenceId: collectingOrder.id,
        });
        window.dispatchEvent(new CustomEvent('alshams_treasury_updated', { detail: { tenantId } }));
      }

      playSuccessSound();
      showNotice(`✓ تم تأكيد تسليم الأوردر وتحصيل ${remaining} ${profile.currencySymbol || 'ج.م'} وإيداعها بالخزينة!`);
      setCollectingOrder(null);
    } catch (err: any) {
      showNotice('تعذر إتمام التحصيل: ' + err.message);
    }
  };

  // Order Lifecycle 5: Returns Management
  const handleConfirmReturn = async () => {
    if (!returningOrder) return;
    const isFull = returnType === 'full';
    const amountToDeduct = isFull ? (returningOrder.paidAmount || returningOrder.finalTotal || 0) : (Number(returnAmount) || 0);

    try {
      const updated: InvoiceRecord = {
        ...returningOrder,
        status: isFull ? 'cancelled' : 'delivered',
        notes: `${returningOrder.notes || ''}\n[مرتجع بتاريخ ${new Date().toLocaleDateString('ar-EG')} بمبلغ ${amountToDeduct} - السبب: ${returnReason || 'غير محدد'}]`,
        updatedAt: Date.now(),
      };
      await tenantStorage.recordSalesOrder(updated);
      await syncWorkshopOrderStatus(updated.id, updated.status || 'cancelled');
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));

      if (returnRestock && returningOrder.items) {
        for (const item of returningOrder.items) {
          if (item.productId) {
            const p = await tenantStorage.getProductById(tenantId, item.productId);
            if (p) {
              p.currentStock = (p.currentStock || 0) + (item.quantity || 1);
              await tenantStorage.mutateProduct(p);
            }
          }
        }
      }

      if (amountToDeduct > 0 && selectedTreasuryId) {
        await tenantStorage.recordSafeTransaction({
          id: 'tx_ret_' + Date.now(),
          tenantId,
          workshopId: tenantId,
          type: 'withdrawal',
          safeType: selectedTreasuryId === 'sub' ? 'sub' : 'main',
          amount: amountToDeduct,
          balanceAfter: 0,
          date: new Date().toISOString(),
          notes: `رد قيمة مرتجع أوردر #${returningOrder.invoiceNumber}`,
          createdAt: Date.now(),
          createdBy: profile.artistName || 'artisan',
          referenceId: returningOrder.id,
        });
        window.dispatchEvent(new CustomEvent('alshams_treasury_updated', { detail: { tenantId } }));
      }

      playAlertSound();
      showNotice(`✓ تم تسجيل المرتجع بقيمة ${amountToDeduct} ${profile.currencySymbol || 'ج.م'} وتعديل رصيد الخزينة`);
      setReturningOrder(null);
    } catch (err: any) {
      showNotice('تعذر معالجة المرتجع: ' + err.message);
    }
  };

  // Drag-and-Drop product reordering state (synced to sortOrder so public storefront reflects exact order)
  const [draggedProdId, setDraggedProdId] = useState<string | null>(null);
  const [dragOverProdId, setDragOverProdId] = useState<string | null>(null);

  // Filtered products (sorted by artisan's custom sortOrder)
  const filteredProducts = useMemo(() => {
    const q = prodSearch.toLowerCase().trim();
    return [...products]
      .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999))
      .filter((p) => {
        if (!p.inStore && !p.inMarket) return false;
        const visible = p.inStore !== false && p.isPublishedInStore !== false;
        if (prodVisibilityFilter === 'visible' && !visible) return false;
        if (prodVisibilityFilter === 'hidden' && visible) return false;
        if (!q) return true;
        return (
          p.productName.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.storeDescription || '').toLowerCase().includes(q)
        );
      });
  }, [products, prodSearch, prodVisibilityFilter]);

  const persistProductOrder = async (reorderedFiltered: SavedProductRecord[]) => {
    const rankMap = new Map<string, number>();
    reorderedFiltered.forEach((item, idx) => rankMap.set(item.id, idx + 1));

    const updatedAll = products.map((item) =>
      rankMap.has(item.id)
        ? { ...item, sortOrder: rankMap.get(item.id)!, updatedAt: Date.now() }
        : item
    );
    setProducts(updatedAll);
    playTapSound();
    showNotice('✓ تم تحديث ترتيب المنتجات في متجرك بنجاح!');

    try {
      const changed = updatedAll.filter((item) => rankMap.has(item.id));
      await Promise.all(changed.map((item) => tenantStorage.mutateProduct(item)));
      window.dispatchEvent(new CustomEvent('alshams_products_changed'));
    } catch {}
  };

  const handleReorderProducts = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...filteredProducts];
    const fromIdx = list.findIndex((p) => p.id === sourceId);
    const toIdx = list.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    persistProductOrder(list);
  };

  const handleMoveProductStep = (productId: string, delta: -1 | 1) => {
    const list = [...filteredProducts];
    const idx = list.findIndex((p) => p.id === productId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(targetIdx, 0, moved);
    persistProductOrder(list);
  };

  const orderSourceCounts = useMemo(() => {
    const counts = { all: orders.length, direct_store: 0, marketplace: 0, manual: 0 };
    orders.forEach((o) => {
      const src = resolveOrderSource(o);
      counts[src] += 1;
    });
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.toLowerCase().trim();
    return orders.filter((o) => {
      const src = resolveOrderSource(o);
      if (orderSourceFilter !== 'all' && src !== orderSourceFilter) {
        return false;
      }
      if (orderStatusFilter !== 'all') {
        const st = o.status || 'pending';
        if (orderStatusFilter === 'shipped') {
          if (st !== 'shipped' && st !== 'shipping') return false;
        } else if (orderStatusFilter === 'completed') {
          if (st !== 'delivered' && st !== 'completed') return false;
        } else if (st !== orderStatusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(o.invoiceNumber || (o as any).orderNumber || '').toLowerCase().includes(q) ||
        (!o.isClientDataHiddenFromArtisan &&
          ((o.customerName || '').toLowerCase().includes(q) ||
            (o.customerPhone || '').toLowerCase().includes(q)))
      );
    });
  }, [orders, orderSearch, orderStatusFilter, orderSourceFilter]);

  const storeStats = useMemo(() => {
    const visibleProductsCount = products.filter(
      (p) => p.inStore !== false && p.isPublishedInStore !== false
    ).length;
    const activeOrdersCount = orders.filter((o) =>
      ['pending', 'in_progress', 'packed', 'shipped', 'shipping'].includes(o.status || 'pending')
    ).length;
    const totalSales = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + (Number(o.finalTotal) || 0), 0);
    return { visibleProductsCount, activeOrdersCount, totalSales };
  }, [products, orders]);

  if (!isOpen) return null;

  if (isOwnerPreviewOpen) {
    const savedThemeId = normalizeStorefrontThemeId(storeConfig.themePreset);
    const activePreviewTheme = previewThemeId || savedThemeId;
    return (
      <div className="fixed inset-0 z-50 bg-[#060B18] overflow-y-auto flex flex-col">
        <ThemePreviewDecisionBar
          previewThemeId={activePreviewTheme}
          savedThemeId={savedThemeId}
          saving={savingConfig}
          onChangePreviewTheme={(id) => setPreviewThemeId(id)}
          onConfirmApply={async (chosenId) => {
            const nextCfg: ArtisanStoreConfig = {
              ...storeConfig,
              themePreset: chosenId,
            };
            setStoreConfig(nextCfg);
            saveStoredArtisanStoreConfig(tenantId, nextCfg);
            await handleSaveStoreConfigCloud(nextCfg);
            setPreviewThemeId(null);
            setIsOwnerPreviewOpen(false);
          }}
          onCancel={() => {
            setPreviewThemeId(null);
            setIsOwnerPreviewOpen(false);
          }}
        />
        <div className="flex-1">
          <PublicStorefrontView
            slug={artisanSlug || tenantId}
            isOwnerPreview={true}
            onClosePreview={() => {
              setPreviewThemeId(null);
              setIsOwnerPreviewOpen(false);
            }}
            localFallbackProducts={products}
            ownerProfile={profile}
            previewThemeOverride={activePreviewTheme}
            localConfigOverride={storeConfig}
          />
        </div>
      </div>
    );
  }

  const activeCurrencyMeta = getCurrencyInfo(storeConfig.storeCurrency);
  const activeTheme = resolveStorefrontTheme(
    storeConfig.themePreset,
    storeConfig.customThemeOverrides
  );
  const pendingOrdersCount = orders.filter((o) =>
    ['pending', 'in_progress', 'packed'].includes(o.status || '')
  ).length;

  const studioDockItems: Array<{
    id: BuilderTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'studio', label: 'الواجهة', icon: Layers },
    { id: 'appearance', label: 'المظهر', icon: Palette },
    { id: 'products', label: 'الأصناف', icon: ShoppingBag },
    { id: 'promotions', label: 'العروض', icon: Megaphone },
    { id: 'analytics', label: 'التحليلات', icon: BarChart3 },
    { id: 'languages', label: 'الهوية', icon: Globe },
    { id: 'qr', label: 'المشاركة', icon: QrCode },
  ];

  return (
    <div
      className={
        isInlinePage
          ? 'w-full space-y-3 animate-in fade-in duration-200 text-right overscroll-x-none touch-pan-y'
          : 'fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-[#060B18]/75 backdrop-blur-sm animate-in fade-in duration-200 overscroll-x-none touch-pan-y'
      }
    >
      <div
        className={
          isInlinePage
            ? 'bg-[#F2ECE1] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] w-full rounded-3xl border border-[#D4CCBC] dark:border-[#22355E] shadow-sm flex flex-col overflow-hidden text-right relative'
            : 'bg-[#F2ECE1] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] w-full max-w-6xl h-full sm:max-h-[94vh] sm:rounded-3xl border-0 sm:border-2 border-[#D4CCBC] dark:border-[#EA580C]/45 shadow-2xl flex flex-col overflow-hidden text-right relative'
        }
      >
        {/* Ultra-Slim Unified Studio Top Bar: Store Name + Active Theme + Dropdown Menu */}
        {!isOrdersOnlyPage && (
          <div className="px-3 sm:px-5 py-2.5 bg-[#FFFDF8] dark:bg-[#0B1326] border-b border-[#D4CCBC] dark:border-[#1E2E52] flex items-center justify-between gap-2 relative z-30">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#E9E2D4] to-[#F5DFC6] dark:from-[#EA580C]/20 dark:to-[#F59E0B]/10 border border-[#EA580C]/35 text-[#C2410C] dark:text-amber-300 flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] truncate leading-tight">
                  {profile.brandName || profile.artistName}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setIsThemeStoreOpen(true);
                  }}
                  className="text-[10px] font-bold text-[#EA580C] dark:text-amber-400 hover:underline truncate flex items-center gap-1 cursor-pointer max-w-full"
                  title="اضغط لتغيير السمة من متجر السمات"
                >
                  <Palette className="w-3 h-3 shrink-0" />
                  <span className="truncate">السمة: {activeTheme.nameAr}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setIsOwnerPreviewOpen(true);
                }}
                title="معاينة المتجر العام"
                className="h-8 px-2.5 rounded-xl bg-[#0C1427] dark:bg-[#132040] hover:bg-[#EA580C] text-[#FBBF24] hover:text-white border border-[#22355E] text-[11px] font-black inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">معاينة</span>
              </button>

              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveStoreConfigCloud(storeConfig)}
                title="حفظ ونشر تعديلات المتجر"
                className="h-8 px-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{savingConfig ? 'حفظ...' : 'حفظ'}</span>
              </button>

              {/* Compact Top Dropdown Menu housing Theme Store & All Control Tools */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setIsStudioMenuOpen((v) => !v);
                  }}
                  aria-label="قائمة أدوات الاستوديو"
                  className={`h-8 px-2.5 rounded-xl border text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                    isStudioMenuOpen
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-[#EFE9DC] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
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
                          السمة المفعّلة لمتجرك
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
                        { id: 'studio' as BuilderTabId, label: 'الواجهة والترتيب المباشر', icon: Layers, meta: 'سحب وإفلات' },
                        { id: 'products' as BuilderTabId, label: 'المنتجات والأسعار', icon: ShoppingBag, meta: `${products.length}` },
                        { id: 'analytics' as BuilderTabId, label: 'تحليلات المتجر والنقرات', icon: BarChart3, meta: 'مباشر' },
                        { id: 'appearance' as BuilderTabId, label: 'المظهر والغلاف والتواصل', icon: Palette, meta: activeTheme.nameAr },
                        { id: 'promotions' as BuilderTabId, label: 'البانر وأكواد الخصم', icon: Megaphone, meta: `${storeConfig.coupons.length}` },
                        { id: 'languages' as BuilderTabId, label: 'اللغات والشعار', icon: Globe, meta: `${(storeConfig.enabledLanguages || ['ar', 'en']).length}` },
                        { id: 'qr' as BuilderTabId, label: 'رابط المتجر و QR', icon: QrCode, meta: 'مشاركة' },
                      ].map((item) => {
                        const ItemIcon = item.icon;
                        const isCur = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setActiveTab(item.id);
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

              {!isInlinePage && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="إغلاق"
                  className="w-8 h-8 rounded-xl bg-[#E9E2D4] hover:bg-[#DFD7C6] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Feedback Alert */}
        {feedback && (
          <div className="px-4 py-2 bg-[#F5DFC6]/80 dark:bg-amber-500/20 border-b border-[#EA580C]/30 text-[#9A3412] dark:text-amber-200 text-xs font-bold text-center">
            {feedback}
          </div>
        )}

        {/* TAB 0 (DEFAULT): Live Interactive Visual Studio Canvas */}
        {activeTab === 'studio' && !isOrdersOnlyPage && (
          <StoreVisualStudioCanvas
            role="artisan"
            storeName={profile.brandName || profile.artistName || 'متجري'}
            storeLogo={
              storeConfig.logoArUrl ||
              (profile as any)?.logo_url ||
              profile.logoUrl ||
              profile.logoBase64
            }
            currencySymbol={activeCurrencyMeta.symbol}
            themeId={normalizeStorefrontThemeId(storeConfig.themePreset)}
            customOverrides={storeConfig.customThemeOverrides}
            onChangeOverrides={(nextOv) => {
              const next = { ...storeConfig, customThemeOverrides: nextOv };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            sectionOrder={
              storeConfig.sectionOrder || [
                'promo_banner',
                'hero_header',
                'products_grid',
                'portfolio_gallery',
                'contact_footer',
              ]
            }
            hiddenSections={storeConfig.hiddenSections || []}
            onChangeSectionOrder={(nextOrder) => {
              const next = { ...storeConfig, sectionOrder: nextOrder };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            onToggleSectionVisibility={(secId: StorefrontSectionId) => {
              const cur = storeConfig.hiddenSections || [];
              const nextHidden = cur.includes(secId)
                ? cur.filter((x) => x !== secId)
                : [...cur, secId];
              const next = { ...storeConfig, hiddenSections: nextHidden };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            layoutCols={storeConfig.layoutCols || 2}
            onChangeLayoutCols={(cols) => {
              const next = { ...storeConfig, layoutCols: cols };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            coverUrl={storeConfig.coverUrl}
            uploadingCover={uploadingStudioCover}
            onUploadCoverFile={async (file) => {
              setUploadingStudioCover(true);
              try {
                const { url, sizeKb, deletedOld } = await compressUploadAndReplaceMedia(file, {
                  previousUrl: storeConfig.coverUrl,
                  folder: 'covers',
                  filePrefix: 'artisan_hero_desktop',
                  maxWidth: 1600,
                  maxHeight: 1080,
                  targetMaxKb: 95,
                });
                const next = { ...storeConfig, coverUrl: url, showCover: true };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
                await saveArtisanStoreConfigCloud(tenantId, next);
                showNotice(
                  `تم ضغط ورفع الغلاف (${sizeKb} ك.ب)${deletedOld ? ' وحذف الصورة القديمة' : ''} ونشره سحابياً فوراً`
                );
              } catch {
                showNotice('تعذر رفع الصورة');
              } finally {
                setUploadingStudioCover(false);
              }
            }}
            onRemoveCover={async () => {
              const oldUrl = storeConfig.coverUrl;
              const next = { ...storeConfig, coverUrl: '' };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
              await deleteReplacedMediaIfStored(oldUrl);
              await saveArtisanStoreConfigCloud(tenantId, next);
              showNotice('تم حذف صورة الغلاف نهائياً وتحديث المتجر سحابياً');
            }}
            headline={storeConfig.welcomeMessage || ''}
            onChangeHeadline={(val) => {
              const next = { ...storeConfig, welcomeMessage: val, showWelcomeMessage: true };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            subtitle={storeConfig.artistStory || ''}
            onChangeSubtitle={(val) => {
              const next = { ...storeConfig, artistStory: val, showArtistStory: true };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            promoBannerText={storeConfig.promoBanner?.text}
            promoBannerEnabled={storeConfig.promoBanner?.enabled}
            items={filteredProducts.map((p) => {
              const pricing = resolveProductOfferPricing(
                p,
                p.sizeVariants?.[0]?.label,
                activeCurrencyMeta.code,
                false
              );
              return {
                id: p.id,
                name: p.productName,
                price: pricing.finalPrice,
                category: p.category,
                imageUrl: p.imageUrl,
                isVisible: p.inStore !== false && p.isPublishedInStore !== false,
              };
            })}
            onReorderItems={handleReorderProducts}
            onMoveItemStep={handleMoveProductStep}
            onEditItem={(id) => {
              const found = products.find((x) => x.id === id);
              if (found) setEditingProduct(found);
            }}
            onToggleItemVisibility={(id) => {
              const found = products.find((x) => x.id === id);
              if (found) handleToggleProductVisibility(found);
            }}
            onAddNewItem={() => {
              setActiveTab('products');
              setIsDirectAddOpen(true);
            }}
            galleryImages={Array.from(
              new Set([
                ...(storeConfig.portfolioItems || []).map((g) => g.imageUrl).filter(Boolean),
                ...filteredProducts.map((p) => p.imageUrl || '').filter(Boolean),
              ])
            )}
            contactPhone={
              storeConfig.socialLinks?.whatsapp ||
              storeConfig.socialLinks?.phone ||
              profile.phoneNumber
            }
            saving={savingConfig}
            onSaveCloud={() => handleSaveStoreConfigCloud(storeConfig)}
            onOpenThemeStore={() => setIsThemeStoreOpen(true)}
            onOpenFullPreview={() => setIsOwnerPreviewOpen(true)}
            onJumpToTab={(t) => setActiveTab(t as BuilderTabId)}
            heroCtaText={storeConfig.heroCtaText || ''}
            onChangeHeroCtaText={(val) => {
              const next = { ...storeConfig, heroCtaText: val };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            showPersonalProfileInStore={storeConfig.showPersonalProfileInStore !== false}
            onTogglePersonalProfileInStore={() => {
              const nextVal = storeConfig.showPersonalProfileInStore === false;
              const next = { ...storeConfig, showPersonalProfileInStore: nextVal };
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            heroEditorValue={{
              heroMediaMode: storeConfig.heroMediaMode || 'images',
              heroImageVisible: storeConfig.showCover !== false,
              heroShowTextAndButtons: storeConfig.heroShowTextAndButtons !== false,
              heroDesktopBg: storeConfig.coverUrl || '',
              heroMobileBg: storeConfig.mobileCoverUrl || '',
              heroDesktopFocalX: storeConfig.heroDesktopFocalX ?? 50,
              heroDesktopFocalY: storeConfig.heroDesktopFocalY ?? 50,
              heroMobileFocalX: storeConfig.heroMobileFocalX ?? 50,
              heroMobileFocalY: storeConfig.heroMobileFocalY ?? 50,
              heroDesktopFit: storeConfig.heroDesktopFit || 'cover',
              heroMobileFit: storeConfig.heroMobileFit || 'cover',
              heroYoutubeUrl: storeConfig.heroYoutubeUrl || '',
              heroYoutubeOrientation: storeConfig.heroYoutubeOrientation,
              heroImageOpacity:
                typeof storeConfig.heroImageOpacity === 'number'
                  ? storeConfig.heroImageOpacity
                  : 0.88,
              heroVerticalAlign: storeConfig.heroVerticalAlign || 'center',
              heroHorizontalAlign: storeConfig.heroHorizontalAlign || 'right',
              heroTextOffsetY: storeConfig.heroTextOffsetY || 0,
              heroTextOffsetX: storeConfig.heroTextOffsetX || 0,
              heroExtraButtons: storeConfig.heroExtraButtons || [],
            }}
            onChangeHeroEditor={(nextHero) => {
              const next: ArtisanStoreConfig = {
                ...storeConfig,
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
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            onAutoCloudSyncHero={async (nextHero) => {
              const next: ArtisanStoreConfig = {
                ...storeConfig,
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
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
              await handleSaveStoreConfigCloud(next);
            }}
            onNotifySuccess={(msg) => showNotice(msg)}
            onNotifyError={(msg) => showNotice(msg)}
          />
        )}

        {/* TAB 1: Products Studio, Currency, Sizes & Discounts */}
        {activeTab === 'products' && (
          <div className="p-3 sm:p-5 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y space-y-4">
            {isDirectAddOpen ? (
              <DirectCatalogProductPage
                isOpen={true}
                onClose={() => setIsDirectAddOpen(false)}
                profile={profile}
                defaultPublishToStore={true}
                onSaved={(newRecord, syncResult) => {
                  setProducts((prev) => [newRecord, ...prev.filter((x) => x.id !== newRecord.id)]);
                  if (syncResult && !syncResult.cloudSynced) {
                    showNotice('اتحفظ على جهازك، وهنرفعه أول ما المشكلة تتحل');
                  } else {
                    playSuccessSound();
                    showNotice(
                      newRecord.inStore
                        ? `تم إضافة "${newRecord.productName}" وعرضه بمتجرك فوراً!`
                        : `تم حفظ "${newRecord.productName}" في الكتالوج فقط.`
                    );
                  }
                }}
              />
            ) : (
            <>
            {/* Compact Store Performance Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] block">المعروض للعملاء</span>
                  <span className="text-base sm:text-lg font-black font-mono tabular-nums text-[#0C1427] dark:text-[#F7F3EA]">
                    {storeStats.visibleProductsCount} منتج
                  </span>
                </div>
                <ShoppingBag className="w-5 h-5 text-[#EA580C] opacity-75 shrink-0 hidden sm:block" />
              </div>

              <div className="p-3 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] block">طلبات جارية</span>
                  <span className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-700 dark:text-amber-300">
                    {storeStats.activeOrdersCount} طلب
                  </span>
                </div>
                <Package className="w-5 h-5 text-amber-600 opacity-75 shrink-0 hidden sm:block" />
              </div>

              <div className="p-3 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] block">إجمالي مبيعات المتجر</span>
                  <span className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {storeStats.totalSales.toLocaleString('ar-EG')} ج.م
                  </span>
                </div>
                <DollarSign className="w-5 h-5 text-emerald-600 opacity-75 shrink-0 hidden sm:block" />
              </div>
            </div>

            {/* Currency Switcher & Search Toolbar */}
            <div className="p-3 rounded-2xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <button
                  type="button"
                  onClick={() => setIsDirectAddOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0 transition active:scale-95"
                  title="إضافة منتج مباشر لمتجرك فوراً"
                >
                  <Plus className="w-4 h-4" />
                  <span>منتج مباشر</span>
                </button>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#475569]" />
                  <input
                    type="text"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="ابحث في منتجات متجرك..."
                    className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#E9E2D4] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div className="flex items-center gap-1 bg-[#E9E2D4] dark:bg-[#060B18] p-1 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-black">
                  {[
                    { id: 'all' as const, label: 'الكل' },
                    { id: 'visible' as const, label: 'الظاهرة' },
                    { id: 'hidden' as const, label: 'المخفية' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setProdVisibilityFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                        prodVisibilityFilter === f.id
                          ? 'bg-[#EA580C] text-white'
                          : 'text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-black text-[#C2410C] dark:text-amber-300 flex items-center gap-1 shrink-0">
                  <Coins className="w-4 h-4" />
                  <span>عملة تسعير الورشة:</span>
                </span>
                <select
                  value={storeConfig.storeCurrency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#E9E2D4] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black cursor-pointer outline-none focus:border-[#EA580C]"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.nameAr} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeCurrencyMeta.code !== 'EGP' && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                💡 عملة ورشتك الحالية ({activeCurrencyMeta.nameAr}) — يتم تحويل أسعارك تلقائياً إلى الجنيه المصري (ج.م) عند العرض في سوق الشمساوية المركزي.
              </div>
            )}

            {/* 3-Second Pending Admin Review Banner */}
            {pendingAdminBanner && (
              <div className="px-4 py-3 rounded-2xl bg-rose-600 text-white font-black text-xs sm:text-sm flex items-center justify-between gap-2 shadow-lg animate-fade-in">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 animate-pulse shrink-0" />
                  <span>{pendingAdminBanner}</span>
                </div>
                <span className="text-[10px] opacity-85">بانتظار اعتماد السوبر أدمن للعرض بسوق الشمساوية</span>
              </div>
            )}

            {/* Multi-select & Bulk Export to Market Bar */}
            {filteredProducts.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#E9E2D4]/70 dark:bg-[#132040]/70 border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedMarketIds.size === filteredProducts.length) {
                      setSelectedMarketIds(new Set());
                    } else {
                      setSelectedMarketIds(new Set(filteredProducts.map((p) => p.id)));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black cursor-pointer"
                >
                  {selectedMarketIds.size === filteredProducts.length && filteredProducts.length > 0 ? (
                    <CheckSquare className="w-4 h-4 text-[#EA580C]" />
                  ) : (
                    <Square className="w-4 h-4 text-[#475569]" />
                  )}
                  <span>
                    {selectedMarketIds.size === filteredProducts.length
                      ? 'إلغاء تحديد الكل'
                      : `تحديد الكل للتصدير لسوق الشمساوية (${filteredProducts.length})`}
                  </span>
                </button>

                {selectedMarketIds.size > 0 && (
                  <button
                    type="button"
                    disabled={exportingToMarket}
                    onClick={() =>
                      handleBulkExportToMarket(filteredProducts.filter((p) => selectedMarketIds.has(p.id)))
                    }
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] hover:from-[#9A3412] hover:to-[#EA580C] text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-55"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {exportingToMarket
                        ? 'جاري التصدير...'
                        : `تصدير المحدد لسوق الشمساوية (${selectedMarketIds.size})`}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Products Grid */}
            {loading ? (
              <div className="p-10 text-center text-xs font-bold text-[#475569]">جاري تحميل منتجات الورشة...</div>
            ) : filteredProducts.length === 0 ? (
              <div className="p-10 text-center rounded-3xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                <Store className="w-12 h-12 mx-auto text-[#EA580C]/70" />
                <h4 className="text-sm font-black text-[#0C1427] dark:text-amber-200">
                  لا توجد منتجات في متجرك حالياً
                </h4>
                <p className="text-xs text-[#334155] dark:text-[#CBD5E1] max-w-md mx-auto">
                  أضف أول منتج مباشر الآن وابدأ البيع ومشاركة رابط متجرك فوراً، أو استورد المنتج لاحقاً في حاسبة التكاليف.
                </p>
                <button
                  type="button"
                  onClick={() => setIsDirectAddOpen(true)}
                  className="mx-auto px-5 py-2.5 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>منتج مباشر</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredProducts.length > 1 && (
                  <div className="px-3 py-1.5 rounded-xl bg-[#E9E2D4]/60 dark:bg-[#132040]/60 border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] flex items-center gap-1.5">
                    <GripVertical className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                    <span>اسحب أي منتج وأفلته لترتيب ظهوره في متجرك، أو استخدم أسهم التقديم والتأخير على الموبايل.</span>
                  </div>
                )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {filteredProducts.map((p, idx) => {
                  const isVisible = p.inStore !== false && p.isPublishedInStore !== false;
                  const pricing = resolveProductOfferPricing(
                    p,
                    p.sizeVariants?.[0]?.label,
                    activeCurrencyMeta.code,
                    false
                  );
                  const sizesCount = p.sizeVariants?.length || p.availableSizes?.length || 0;
                  const isChecked = selectedMarketIds.has(p.id);
                  const isApprovedInMarket = Boolean(
                    p.inMarket && (p.marketStatus === 'approved' || p.isMarketplaceApproved)
                  );
                  const isPendingInMarket = Boolean(
                    p.inMarket && !isApprovedInMarket && p.marketStatus !== 'rejected'
                  );
                  const isRejectedInMarket = Boolean(p.inMarket && p.marketStatus === 'rejected');
                  const storeStatus = getStoreProductStatus(p);
                  const isDragging = draggedProdId === p.id;
                  const isDragOver = dragOverProdId === p.id && draggedProdId !== p.id;

                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedProdId(p.id);
                        e.dataTransfer.effectAllowed = 'move';
                        try {
                          e.dataTransfer.setData('text/plain', p.id);
                        } catch {}
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverProdId !== p.id) setDragOverProdId(p.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverProdId === p.id) setDragOverProdId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const srcId = draggedProdId || e.dataTransfer.getData('text/plain');
                        setDraggedProdId(null);
                        setDragOverProdId(null);
                        if (srcId && srcId !== p.id) {
                          handleReorderProducts(srcId, p.id);
                        }
                      }}
                      onDragEnd={() => {
                        setDraggedProdId(null);
                        setDragOverProdId(null);
                      }}
                      className={`rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border p-3 flex flex-col justify-between transition shadow-sm ${storeStatus.borderAccentClass} ${
                        isDragging
                          ? 'opacity-60 scale-[0.98] ring-2 ring-[#EA580C]'
                          : isDragOver
                          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/60 bg-[#F5DFC6]/35 dark:bg-[#132040]'
                          : isChecked
                          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/40'
                          : isVisible
                          ? 'border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                          : 'border-dashed border-rose-400/60 opacity-85'
                      }`}
                    >
                      <div>
                        {/* Drag & Reorder Mini Header */}
                        <div className="flex items-center justify-between gap-1.5 mb-2">
                          <div className="inline-flex items-center gap-1 text-[10px] font-black text-[#475569] dark:text-[#94A3B8] cursor-grab active:cursor-grabbing select-none">
                            <GripVertical className="w-3.5 h-3.5 text-[#EA580C]" />
                            <span className="font-mono">#{idx + 1}</span>
                            {pricing.isBestSeller && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-800 dark:text-amber-300">
                                ⭐ الأكثر طلباً
                              </span>
                            )}
                          </div>
                          {filteredProducts.length > 1 && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveProductStep(p.id, -1)}
                                title="تقديم للأمام"
                                className="w-6 h-6 rounded-lg bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === filteredProducts.length - 1}
                                onClick={() => handleMoveProductStep(p.id, 1)}
                                title="تأخير للخلف"
                                className="w-6 h-6 rounded-lg bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="relative w-full h-36 rounded-xl overflow-hidden bg-[#E9E2D4] dark:bg-[#132040] mb-2.5 border border-[#D4CCBC] dark:border-[#22355E]">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#EA580C]/60">
                              <ShoppingBag className="w-8 h-8" />
                            </div>
                          )}

                          {/* Select checkbox top-left */}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedMarketIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(p.id)) next.delete(p.id);
                                else next.add(p.id);
                                return next;
                              })
                            }
                            className="absolute top-2 left-2 w-7 h-7 rounded-lg bg-white/95 dark:bg-[#0C1427]/90 border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center shadow-xs cursor-pointer"
                            title="تحديد للتصدير لسوق الشمساوية"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[#EA580C]" />
                            ) : (
                              <Square className="w-4 h-4 text-[#475569]" />
                            )}
                          </button>

                          {/* Single clean status tag */}
                          {pricing.badgeText ? (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-[#0C1427]/90 text-[#FBBF24] text-[10px] font-black shadow-xs">
                              {pricing.badgeText}
                            </span>
                          ) : !isVisible ? (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black shadow-xs">
                              مخفي عن العملاء
                            </span>
                          ) : null}

                          {p.videoUrl && (
                            <div className="absolute bottom-2 right-2 z-10">
                              <ProductVideoThumbnail
                                videoUrl={p.videoUrl}
                                fallbackImage={p.imageUrl}
                                title={p.productName}
                                compact
                              />
                            </div>
                          )}

                          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-lg bg-[#0C1427]/85 text-amber-300 font-mono text-xs font-black tabular-nums">
                            {pricing.hasDiscount && (
                              <span className="line-through opacity-60 text-[10px] ml-1.5">
                                {pricing.originalPrice}
                              </span>
                            )}
                            <span>
                              {pricing.finalPrice} {activeCurrencyMeta.symbol}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 mb-2.5">
                          <h4 className="font-black text-sm text-[#0C1427] dark:text-[#F7F3EA] truncate">
                            {p.productName}
                          </h4>
                          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                            {p.craftName || p.category} ·{' '}
                            {sizesCount > 0 ? `${sizesCount} مقاسات` : 'مقاس موحد'} ·{' '}
                            {(p.currentStock || 0) > 0 ? `مخزون: ${p.currentStock}` : 'بالطلب'}
                          </p>
                          {p.storeDescription && (
                            <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1] line-clamp-1">
                              {p.storeDescription}
                            </p>
                          )}
                        </div>

                        {/* Store 3-Color Status Strip (Green = Market, Yellow = My Store Only, Red = Hidden) */}
                        <div className="mb-2.5">
                          {storeStatus.color === 'red' ? (
                            <button
                              type="button"
                              onClick={() => handleToggleProductVisibility(p)}
                              className="w-full px-2.5 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/40 text-rose-700 dark:text-rose-300 flex items-center justify-between text-[11px] font-black cursor-pointer transition"
                            >
                              <span className="flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${storeStatus.dotClass}`} />
                                <span>مخفي مؤقتاً عن العملاء</span>
                              </span>
                              <span className="text-[10px] underline">إظهار</span>
                            </button>
                          ) : storeStatus.color === 'green' ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (storeStatus.isPendingInMarket) triggerPendingAdminBanner();
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-400/60 flex items-center justify-between text-[11px] font-black text-emerald-800 dark:text-emerald-200 ${
                                storeStatus.isPendingInMarket ? 'cursor-pointer' : 'cursor-default'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${storeStatus.dotClass}`} />
                                <span>{storeStatus.shortLabel}</span>
                              </span>
                              <span className="text-[10px]">
                                {storeStatus.isApprovedInMarket ? 'معتمد ✓' : 'قيد المراجعة'}
                              </span>
                            </button>
                          ) : isRejectedInMarket ? (
                            <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-400 text-[10px] font-bold text-rose-800 dark:text-rose-200">
                              مرفوض من السوق{p.rejectReason ? `: ${p.rejectReason}` : ' — عدّل وأعد الإرسال'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBulkExportToMarket([p])}
                              className="w-full px-2.5 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-500/40 text-amber-900 dark:text-amber-300 flex items-center justify-between text-[11px] font-black cursor-pointer transition"
                            >
                              <span className="flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${storeStatus.dotClass}`} />
                                <span>في متجري فقط</span>
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] underline">
                                <Send className="w-3 h-3" />
                                <span>تصدير للسوق</span>
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#D4CCBC] dark:border-[#22355E] space-y-1.5 text-xs">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingProduct(p)}
                            className="py-1.5 px-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] hover:from-[#9A3412] hover:to-[#EA580C] text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل ومقاسات</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleProductVisibility(p)}
                            title={isVisible ? 'العين خضراء: ظاهر للعملاء — اضغط للإخفاء المؤقت' : 'العين رصاصي: مخفي مؤقتاً — اضغط للإظهار'}
                            className={`py-1.5 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 border cursor-pointer transition ${
                              isVisible
                                ? 'bg-emerald-500/12 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                                : 'bg-stone-200/80 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            {isVisible ? (
                              <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-stone-400" />
                            )}
                            <span>{isVisible ? 'ظاهر بمتجري' : 'مخفي مؤقتاً'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickAddToCart(p)}
                            className="flex-1 py-1 rounded-lg bg-[#E9E2D4] hover:bg-[#DFD7C6] dark:bg-[#132040] dark:hover:bg-[#1A2B54] text-[#0C1427] dark:text-[#F7F3EA] text-[10px] font-bold cursor-pointer"
                          >
                            تجربة السلة
                          </button>
                          {onOpenCalculatorForRecord && (
                            <button
                              type="button"
                              onClick={() => {
                                playTapSound();
                                onOpenCalculatorForRecord(p);
                              }}
                              className="flex-1 py-1 rounded-lg bg-[#E9E2D4] hover:bg-[#DFD7C6] dark:bg-[#132040] dark:hover:bg-[#1A2B54] text-[#C2410C] dark:text-amber-300 text-[10px] font-bold cursor-pointer"
                            >
                              الحاسبة
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            )}

            {/* Slim Store 3-Color Guidance Legend in the FOOTER */}
            <footer className="mt-4 px-3.5 py-2.5 rounded-2xl bg-[#EFE9DC]/70 dark:bg-[#0A1124]/80 border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
              <span>دليل ألوان متجري:</span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>أخضر: مصدّر لسوق الشمساوية</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>أصفر: في متجري فقط</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span>أحمر: مخفي مؤقتاً (العين رصاصي)</span>
                </span>
              </div>
            </footer>
            </>
            )}
          </div>
        )}

        {/* TAB 2: Appearance, Themes, Story & Before/After Gallery */}
        {activeTab === 'appearance' && (
          <ArtisanStorefrontBuilderPanel
            mode="appearance"
            config={storeConfig}
            saving={savingConfig}
            brandName={profile.brandName || profile.artistName}
            artistName={profile.artistName}
            onChange={(next) => {
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            onSaveCloud={handleSaveStoreConfigCloud}
            onOpenPreview={() => {
              setPreviewThemeId(normalizeStorefrontThemeId(storeConfig.themePreset));
              setIsOwnerPreviewOpen(true);
            }}
            onPreviewTheme={(id) => {
              setPreviewThemeId(id);
              setIsOwnerPreviewOpen(true);
            }}
            onOpenThemeStore={() => setIsThemeStoreOpen(true)}
            onOpenPersonalProfile={onOpenPersonalProfile}
          />
        )}

        {/* TAB 3: Promo Banner & Store Coupons */}
        {activeTab === 'promotions' && (
          <ArtisanStorefrontBuilderPanel
            mode="promotions"
            config={storeConfig}
            saving={savingConfig}
            brandName={profile.brandName || profile.artistName}
            artistName={profile.artistName}
            onChange={(next) => {
              setStoreConfig(next);
              saveStoredArtisanStoreConfig(tenantId, next);
            }}
            onSaveCloud={handleSaveStoreConfigCloud}
          />
        )}

        {/* TAB 3.5: Languages & Bilingual Logo Studio (inside Store Settings gear) */}
        {activeTab === 'languages' && (
          <div className="p-4 sm:p-5 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y space-y-4">
            <MultilingualContentStudio
              title="اللغات والشعار ثنائي اللغة لمتجرك"
              subtitle="أسعارك تُعرض تلقائياً بعملة بلدك وتتحول لعملة الزائر الدولي أوتوماتيكياً — تحكّم هنا في اللغات والشعار العربي/الإنجليزي"
              enabledLanguages={storeConfig.enabledLanguages || ['ar', 'en']}
              onChangeEnabledLanguages={(langs) => {
                const next = { ...storeConfig, enabledLanguages: langs };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
              }}
              defaultLanguage={storeConfig.defaultLanguage || 'ar'}
              onChangeDefaultLanguage={(lang) => {
                const next = { ...storeConfig, defaultLanguage: lang };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
              }}
              showCurrencies={false}
              showBilingualLogos={true}
              defaultLogoUrl={
                (profile as any)?.logo_url || profile.logoUrl || profile.logoBase64 || '/alshams_falcon_emblem.png'
              }
              logoArUrl={storeConfig.logoArUrl || ''}
              logoEnUrl={storeConfig.logoEnUrl || ''}
              onChangeLogoAr={(url) => {
                const next = { ...storeConfig, logoArUrl: url };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
              }}
              onChangeLogoEn={(url) => {
                const next = { ...storeConfig, logoEnUrl: url };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
              }}
              fields={[
                {
                  key: 'brandName',
                  labelAr: 'اسم المتجر / العلامة',
                  sourceArabicValue: profile.brandName || profile.artistName || '',
                },
                {
                  key: 'welcomeMessage',
                  labelAr: 'رسالة الترحيب بالعملاء',
                  sourceArabicValue: storeConfig.welcomeMessage || '',
                },
                {
                  key: 'artistStory',
                  labelAr: 'قصة الورشة والحرفة',
                  sourceArabicValue: storeConfig.artistStory || '',
                  multiline: true,
                },
                {
                  key: 'craftBadge',
                  labelAr: 'شارة الحرفة الأصيلة',
                  sourceArabicValue: storeConfig.craftBadge || '',
                },
                {
                  key: 'promoBannerText',
                  labelAr: 'نص الشريط الترويجي',
                  sourceArabicValue: storeConfig.promoBanner?.text || '',
                },
              ]}
              translations={(storeConfig.translations || {}) as any}
              onChangeTranslations={(nextTrans) => {
                const next = { ...storeConfig, translations: nextTrans as any };
                setStoreConfig(next);
                saveStoredArtisanStoreConfig(tenantId, next);
              }}
            />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveStoreConfigCloud(storeConfig)}
                className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingConfig ? 'جاري الحفظ...' : 'حفظ إعدادات اللغات والشعار'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: أوردراتي — Unified Multi-Source Orders & 5-Stage Fulfillment Lifecycle */}
        {activeTab === 'orders' && (
          <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
            {/* 4-Way Order Source Filter Bar */}
            <div className="p-2.5 rounded-2xl bg-[#E9E2D4]/80 dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all' as const, label: 'الكل', count: orderSourceCounts.all },
                { id: 'direct_store' as const, label: 'من متجري مباشرة', count: orderSourceCounts.direct_store },
                { id: 'marketplace' as const, label: 'من سوق الشمساوية', count: orderSourceCounts.marketplace },
                { id: 'manual' as const, label: 'مسجلة بنفسي', count: orderSourceCounts.manual },
              ].map((srcTab) => {
                const isActive = orderSourceFilter === srcTab.id;
                return (
                  <button
                    key={srcTab.id}
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setOrderSourceFilter(srcTab.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white shadow-sm'
                        : 'bg-[#F7F3EA] dark:bg-[#132040] text-[#334155] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                    }`}
                  >
                    <span>{srcTab.label}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        isActive ? 'text-amber-100' : 'text-[#C2410C] dark:text-amber-300'
                      }`}
                    >
                      ({srcTab.count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#D4CCBC] dark:border-[#22355E] pb-3">
              <div className="flex items-center gap-2 flex-1">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#475569]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="ابحث برقم الطلب أو اسم العميل..."
                    className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                >
                  <option value="all">جميع الحالات ({orders.length})</option>
                  <option value="pending">تم الاستلام / جديد</option>
                  <option value="in_progress">جاري التجهيز</option>
                  <option value="packed">تم التغليف</option>
                  <option value="shipped">جاري الشحن</option>
                  <option value="completed">مكتمل</option>
                </select>
              </div>
              <span className="text-xs text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                عرض {filteredOrders.length} من {orders.length}
              </span>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center rounded-3xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                <Package className="w-12 h-12 mx-auto text-[#EA580C]/70" />
                <h4 className="text-sm font-black text-[#0C1427] dark:text-amber-200">لا توجد أوردرات في هذا التصنيف حالياً</h4>
                <p className="text-xs text-[#334155] dark:text-[#CBD5E1] max-w-md mx-auto">
                  ستظهر هنا جميع الطلبيات الواردة من متجرك المباشر أو سوق الشمساوية أو الطلبيات التي تسجلها بنفسك في الورشة.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const remaining = Math.max(0, (order.finalTotal || 0) - (order.paidAmount || 0));
                  const clientHidden = Boolean(order.isClientDataHiddenFromArtisan);
                  const orderSource = resolveOrderSource(order);
                  const sourceText =
                    orderSource === 'direct_store'
                      ? 'متجري مباشرة'
                      : orderSource === 'marketplace'
                      ? 'سوق الشمساوية'
                      : 'مسجل بالورشة';
                  const displayName = clientHidden
                    ? 'عميل سوق الشمساوية (الشحن المركزي)'
                    : order.customerName || 'عميل المتجر';
                  const displayPhone = clientHidden ? 'محمي لإدارة الشحن المركزي' : order.customerPhone || 'بدون هاتف';
                  const displayAddress = clientHidden
                    ? `محافظة ${order.governorate || 'مصر'} — الشحن عبر منظومة الشمساوية`
                    : order.detailedAddress || (order as any).shippingAddress || (order as any).address || 'تسليم بالورشة';

                  const targetDelivery = order.targetDeliveryDate || (order as any).dueDate || order.deliveryDate;
                  const daysRemaining = targetDelivery
                    ? Math.ceil((new Date(targetDelivery).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                    : null;
                  const st = order.status || 'pending';

                  return (
                    <div
                      key={order.id}
                      className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] transition space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D4CCBC] dark:border-[#22355E] pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 h-8 rounded-xl bg-[#E9E2D4] dark:bg-amber-500/20 text-[#C2410C] dark:text-amber-300 flex items-center justify-center font-mono font-bold text-xs">
                            #{order.invoiceNumber || (order as any).orderNumber || order.id.slice(-5)}
                          </span>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="font-black text-sm text-[#0C1427] dark:text-[#F7F3EA]">{displayName}</h5>
                              <span
                                className={`text-[11px] font-black ${
                                  orderSource === 'direct_store'
                                    ? 'text-[#C2410C] dark:text-amber-300'
                                    : orderSource === 'marketplace'
                                    ? 'text-indigo-700 dark:text-sky-300'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                · مصدر الطلب: {sourceText}
                              </span>
                              {clientHidden && (
                                <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>وضع الخصوصية</span>
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[#334155] dark:text-[#CBD5E1] font-mono" dir={clientHidden ? 'rtl' : 'ltr'}>
                              {displayPhone}
                            </span>
                            <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] block mt-0.5">
                              {displayAddress}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {daysRemaining !== null && st !== 'completed' && st !== 'delivered' && st !== 'cancelled' && (
                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold flex items-center gap-1 font-mono ${
                                daysRemaining > 2
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-300'
                                  : daysRemaining > 0
                                  ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-900 dark:text-orange-300 border-orange-300'
                                  : 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-300'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              <span>
                                {daysRemaining > 0
                                  ? `باقي ${daysRemaining} يوم`
                                  : daysRemaining === 0
                                  ? 'التسليم اليوم'
                                  : `متأخر ${Math.abs(daysRemaining)} يوم`}
                              </span>
                            </span>
                          )}

                          {st === 'pending_deposit' && (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-400/50 text-xs font-black">
                              ⏳ بانتظار تأكيد العربون
                            </span>
                          )}
                          {st === 'confirmed' && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-black">
                              ✅ تم تأكيد العربون
                            </span>
                          )}
                          {st === 'pending' && (
                            <span className="px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 text-xs font-black">
                              تم الاستلام 🆕
                            </span>
                          )}
                          {st === 'in_progress' && (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-black">
                              جاري التجهيز 🔨
                            </span>
                          )}
                          {st === 'packed' && (
                            <span className="px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-300 text-xs font-black">
                              تم التجهيز والتغليف 📦
                            </span>
                          )}
                          {(st === 'shipped' || st === 'shipping') && (
                            <span className="px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 text-xs font-black">
                              جاري الشحن 🚚
                            </span>
                          )}
                          {(st === 'completed' || st === 'delivered') && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-black">
                              تم التسليم والتحصيل ✓
                            </span>
                          )}
                          {st === 'cancelled' && (
                            <span className="px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 text-xs font-black">
                              مرتجع / ملغي ✕
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Pending Deposit Verification Strip (Artisan Code + 1-Click WhatsApp + 1-Click Confirm) */}
                      {(() => {
                        const reqDep = Number(order.requiredDepositAmount ?? order.advancePaymentAmount ?? 0);
                        const isAwaitingDeposit =
                          !order.advancePaymentConfirmed &&
                          (order.paidAmount || 0) <= 0 &&
                          reqDep > 0 &&
                          st !== 'cancelled' &&
                          st !== 'completed' &&
                          st !== 'delivered';
                        if (!isAwaitingDeposit) return null;
                        const depCode = order.depositVerificationCode || '';
                        const remAfter = Math.max(0, (order.finalTotal || 0) - reqDep);
                        const cleanPhone = String(order.customerPhone || '').replace(/\D+/g, '');
                        const intlPhone = cleanPhone.startsWith('01') && cleanPhone.length === 11
                          ? `2${cleanPhone}`
                          : cleanPhone;
                        const sendCodeMsg = [
                          `أهلاً بحضرتك أ/ ${order.customerName || 'عميلنا العزيز'} 🌸`,
                          `تم استلام العربون (${reqDep} ${profile.currencySymbol || 'ج.م'}) لطلبك رقم #${order.invoiceNumber} من ${profile.brandName || profile.artistName || 'متجرنا'} بنجاح ✅`,
                          depCode ? `\n🔑 كود تأكيد سداد العربون الخاص بك هو: *${depCode}*\n` : '',
                          `برجاء إدخال هذا الكود في صفحة المتجر لتأكيد الطلب نهائياً وبدء التجهيز.`,
                          `💵 المتبقي عند الاستلام: ${remAfter} ${profile.currencySymbol || 'ج.م'}`,
                        ]
                          .filter(Boolean)
                          .join('\n');
                        return (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-400/70 dark:border-amber-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                            <div className="space-y-0.5 text-right">
                              <p className="font-black text-amber-950 dark:text-amber-200">
                                ⏳ العربون المطلوب ({reqDep} {profile.currencySymbol || 'ج.م'}) لم يُسدد بعد!
                              </p>
                              {depCode && (
                                <p className="text-[11px] font-bold text-amber-900 dark:text-amber-300">
                                  🔑 كود تأكيد العربون لإرساله للعميل بعد الاستلام:{' '}
                                  <span className="font-mono font-black px-2 py-0.5 rounded bg-amber-200/80 dark:bg-amber-500/30 text-[#0C1427] dark:text-white tracking-wider">
                                    {depCode}
                                  </span>
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {!clientHidden && intlPhone.length >= 10 && depCode && (
                                <a
                                  href={`https://wa.me/${intlPhone}?text=${encodeURIComponent(sendCodeMsg)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 shadow-sm"
                                >
                                  <span>📲 إرسال الكود للعميل واتساب</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleConfirmOrderDeposit(order)}
                                className="px-3 py-1.5 rounded-lg bg-[#0C1427] hover:bg-[#1E293B] text-[#FBBF24] font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-sm"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>تأكيد استلام العربون وخصمه</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Items & Financials */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                          <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] block mb-0.5">الأصناف المطلوبة</span>
                          <span className="font-bold text-[#0C1427] dark:text-[#F7F3EA] line-clamp-1">
                            {order.items?.map((i) => `${i.productName} (${i.quantity})`).join('، ') || 'مشغولة يدوية'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                          <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] block mb-0.5">الحساب المالي</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                            إجمالي: {order.finalTotal} | مسدد: {order.paidAmount || 0} {profile.currencySymbol || 'ج.م'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                          <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] block mb-0.5">المتبقي للتحصيل</span>
                          <span className="font-black text-[#C2410C] dark:text-amber-300 font-mono tabular-nums text-sm">
                            {remaining} {profile.currencySymbol || 'ج.م'}
                          </span>
                        </div>
                      </div>

                      {/* Telegram Alert Delivery Failure Notice + 1-Tap Retry */}
                      {(() => {
                        const rawOrder: any = order;
                        const rawNotes = String(rawOrder.customerNotes || rawOrder.customer_notes || '');
                        const metaErrMatch = rawNotes.match(/tgErr=([^;\]]+)/);
                        const tgErrorText = String(
                          rawOrder.telegram_error ||
                            rawOrder.telegramError ||
                            (metaErrMatch ? decodeURIComponent(metaErrMatch[1]) : '')
                        ).trim();
                        const tgFailed =
                          rawOrder.telegram_notified === false ||
                          rawOrder.telegramNotified === false ||
                          Boolean(tgErrorText);
                        if (!tgFailed) return null;
                        return (
                          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="text-rose-800 dark:text-rose-200 font-bold leading-relaxed">
                              ⚠️ لم يصل إشعار هذا الطلب للتيليجرام
                              {tgErrorText ? `: ${tgErrorText}` : ' — تأكد إنك فتحت البوت وضغطت Start الأول.'}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleResendOrderToTelegram(order.id)}
                              disabled={resendingTgOrderId === order.id}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm shrink-0"
                            >
                              <Send className="w-3 h-3" />
                              <span>
                                {resendingTgOrderId === order.id ? 'جارٍ الإعادة...' : 'إعادة إرسال للتيليجرام'}
                              </span>
                            </button>
                          </div>
                        );
                      })()}

                      {/* 5-Step Lifecycle Action Controls */}
                      <div className="pt-2 flex flex-wrap items-center justify-end gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleResendOrderToTelegram(order.id)}
                          disabled={resendingTgOrderId === order.id}
                          className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                          title="إرسال فاتورة الطلب كاملة إلى بوت التيليجرام الخاص بك"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {resendingTgOrderId === order.id ? 'جارٍ الإرسال...' : 'إرسال للتيليجرام'}
                          </span>
                        </button>
                        {(st === 'pending' || st === 'pending_deposit' || st === 'confirmed') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSchedulingOrder(order);
                              const inThreeDays = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
                              setScheduledDeliveryDate(inThreeDays);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                          >
                            <Clock className="w-4 h-4" />
                            <span>بدء التجهيز وتحديد موعد التسليم</span>
                          </button>
                        )}

                        {st === 'in_progress' && (
                          <button
                            type="button"
                            onClick={() => handleMarkPacked(order)}
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                          >
                            <PackageCheck className="w-4 h-4" />
                            <span>تم التجهيز والتغليف 📦</span>
                          </button>
                        )}

                        {(st === 'packed' || st === 'in_progress' || st === 'pending') && (
                          <button
                            type="button"
                            onClick={() => handleStartShipping(order)}
                            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                          >
                            <Truck className="w-4 h-4" />
                            <span>
                              {clientHidden ? 'تحويل للشحن المركزي 🚚' : 'جاري الشحن (إرسال واتساب) 🚚'}
                            </span>
                          </button>
                        )}

                        {st !== 'completed' && st !== 'delivered' && st !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => setCollectingOrder(order)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>تم التسليم والتحصيل ({remaining} {profile.currencySymbol || 'ج.م'})</span>
                          </button>
                        )}

                        {st !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReturningOrder(order);
                              setReturnAmount(order.paidAmount || order.finalTotal || 0);
                            }}
                            className="px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>مرتجع</span>
                          </button>
                        )}

                        {!clientHidden &&
                          (order.customerPhone || '').replace(/\D/g, '').length >= 8 &&
                          (st === 'in_progress' ||
                            st === 'packed' ||
                            st === 'shipped' ||
                            st === 'shipping' ||
                            st === 'delivered' ||
                            st === 'completed') && (
                            <button
                              type="button"
                              onClick={() =>
                                handleNotifyCustomerStageWhatsApp(
                                  order,
                                  st === 'delivered' || st === 'completed'
                                    ? 'delivered'
                                    : st === 'shipped' || st === 'shipping'
                                    ? 'shipped'
                                    : st === 'packed'
                                    ? 'packed'
                                    : 'in_progress'
                                )
                              }
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                              title="إرسال رسالة واتساب جاهزة للعميل حسب مرحلة الطلب الحالية"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>
                                {st === 'delivered' || st === 'completed'
                                  ? 'واتساب تهنئة الاستلام'
                                  : st === 'shipped' || st === 'shipping'
                                  ? 'إبلاغ الشحن واتساب'
                                  : st === 'packed'
                                  ? 'إبلاغ الجاهزية واتساب'
                                  : 'تطمين بدء التنفيذ واتساب'}
                              </span>
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: Store Smart Analytics */}
        {activeTab === 'analytics' && !isOrdersOnlyPage && (
          <div className="p-3 sm:p-5 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y">
            <StoreAnalyticsPanel
              role="artisan"
              storeSlug={artisanSlug || tenantId}
              storeTitle={profile.brandName || profile.artistName || 'متجر الورشة'}
              catalogItems={products.map((p) => ({
                id: String(p.id || ''),
                name: p.productName || 'منتج يدوي',
                price: Number(p.storePrice ?? p.retailPrice ?? 0),
              }))}
              onCopyStoreUrl={handleCopyStoreLink}
            />
          </div>
        )}

        {/* TAB 5: Store URL, QR Code & Marketing Poster */}
        {activeTab === 'qr' && (
          <div className="p-4 sm:p-6 pb-24 flex-1 overflow-y-auto overscroll-x-none touch-pan-y flex flex-col items-center justify-center text-center space-y-5">
            <div className="p-3 rounded-2xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex flex-wrap items-center justify-center gap-2 max-w-xl w-full text-xs">
              <span className="font-black text-[#C2410C] dark:text-amber-300">رابط متجرك المباشر:</span>
              <span className="font-mono text-emerald-800 dark:text-emerald-300 text-[11px] bg-[#E9E2D4] dark:bg-[#060B18] px-2.5 py-1 rounded-lg truncate max-w-xs" dir="ltr">
                {storeUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyStoreLink}
                className="px-3 py-1.5 rounded-xl bg-[#EA580C] text-white font-black flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ</span>
              </button>
            </div>

            <div className="p-5 sm:p-6 rounded-3xl bg-[#F7F3EA] text-[#0C1427] border-4 border-[#EA580C] shadow-2xl max-w-sm w-full space-y-4">
              <div className="space-y-2">
                <div className="flex justify-center">
                  <AlShamsBrandLogo maxWidth={155} maxHeight={64} isDark={false} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#C2410C] block">
                  منظومة الشمساوية • هاند ميد مصر ☀️
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#0C1427]">
                  {profile.brandName || profile.artistName}
                </h3>
                <p className="text-xs text-[#334155] font-bold">
                  امسح الكود بكاميرا الموبايل لزيارة متجرنا وطلب القطع المصنوعة بحب وعناية
                </p>
              </div>

              <div className="w-56 h-56 mx-auto rounded-2xl overflow-hidden border-2 border-[#0C1427] p-2 bg-[#FFFFFF] shadow-inner flex items-center justify-center">
                <QRCodeCanvas
                  id="workshop-qr-canvas"
                  value={storeUrl}
                  size={216}
                  level="H"
                  includeMargin={true}
                  imageSettings={{
                    src: brandAssets.brandIcon?.light || '/brand_icon_light.png',
                    x: undefined,
                    y: undefined,
                    height: 44,
                    width: 44,
                    excavate: true,
                  }}
                />
              </div>

              <div className="space-y-1 border-t border-[#D4CCBC] pt-2">
                <span className="text-[10px] font-bold text-emerald-700 block">
                  🛡️ مشغولات يدوية أصلية 100% بضمان الجودة العالية
                </span>
                <div className="text-[10px] sm:text-[11px] font-mono text-[#334155] truncate" dir="ltr">
                  {storeUrl}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 max-w-lg">
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={handleDownloadHighResPoster}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <span>تحميل بوستر الورشة عالي الدقة للطباعة</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={handleDownloadQR}
                className="px-3.5 py-2.5 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#C2410C] dark:text-amber-300 font-black text-xs flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تحميل كود QR</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={handlePrintPoster}
                className="px-3.5 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-black text-xs flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={handleShareStoreWhatsApp}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 cursor-pointer shadow-md"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة المتجر واتساب</span>
              </motion.button>
            </div>
          </div>
        )}

        {/* Product Editor Studio Modal */}
        {editingProduct && (
          <ArtisanProductEditorModal
            product={editingProduct}
            storeCurrency={storeConfig.storeCurrency}
            availableCouponCodes={(storeConfig.coupons || []).filter((c) => c.active).map((c) => c.code)}
            onClose={() => setEditingProduct(null)}
            onSave={handleSaveEditedProduct}
          />
        )}

        {/* Modal: Schedule Order Delivery */}
        {schedulingOrder && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#060B18]/75 backdrop-blur-xs">
            <div className="bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-[#EA580C] rounded-3xl p-5 max-w-md w-full space-y-4 text-right text-[#0C1427] dark:text-[#F7F3EA] shadow-2xl">
              <h4 className="font-black text-sm text-[#C2410C] dark:text-amber-300 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>تحديد موعد تسليم الأوردر #{schedulingOrder.invoiceNumber}</span>
              </h4>
              <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                حدد تاريخ انتهاء تنفيذ القطعة وجاهزيتها للتسليم للعميل:
              </p>
              <input
                type="date"
                value={scheduledDeliveryDate}
                onChange={(e) => setScheduledDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold outline-none focus:border-[#EA580C]"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchedulingOrder(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSchedule}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-bold text-xs cursor-pointer"
                >
                  تأكيد وبدء التجهيز
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Collect Payment and Handover */}
        {collectingOrder && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#060B18]/75 backdrop-blur-xs">
            <div className="bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-emerald-500 rounded-3xl p-5 max-w-md w-full space-y-4 text-right text-[#0C1427] dark:text-[#F7F3EA] shadow-2xl">
              <h4 className="font-black text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                <span>تحصيل باقي فاتورة أوردر #{collectingOrder.invoiceNumber}</span>
              </h4>
              <div className="p-3 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#475569] dark:text-[#94A3B8]">اسم العميل:</span>
                  <span className="font-bold">
                    {collectingOrder.isClientDataHiddenFromArtisan
                      ? 'عميل سوق الشمساوية (محمي)'
                      : collectingOrder.customerName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569] dark:text-[#94A3B8]">إجمالي الفاتورة:</span>
                  <span className="font-mono">{collectingOrder.finalTotal} {profile.currencySymbol || 'ج.م'}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-bold border-t border-[#D4CCBC] dark:border-[#22355E] pt-1">
                  <span>المبلغ المطلوب تحصيله الآن:</span>
                  <span className="font-mono text-sm">
                    {Math.max(0, (collectingOrder.finalTotal || 0) - (collectingOrder.paidAmount || 0))}{' '}
                    {profile.currencySymbol || 'ج.م'}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#C2410C] dark:text-amber-300 block">إيداع المبلغ في خزينة:</label>
                <select
                  value={selectedTreasuryId}
                  onChange={(e) => setSelectedTreasuryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                >
                  {treasuries.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.balance || 0} {profile.currencySymbol || 'ج.م'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#C2410C] dark:text-amber-300 block">طريقة الاستلام:</label>
                <div className="grid grid-cols-4 gap-1.5 text-xs text-center font-bold">
                  {(['cash', 'instapay', 'vodafone_cash', 'bank'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCollectionMethod(m)}
                      className={`p-2 rounded-xl border transition cursor-pointer ${
                        collectionMethod === m
                          ? 'bg-emerald-600 text-white border-emerald-400 font-black'
                          : 'bg-[#E9E2D4] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E]'
                      }`}
                    >
                      {m === 'cash' ? 'كاش' : m === 'instapay' ? 'إنستاباي' : m === 'vodafone_cash' ? 'محفظة' : 'بنك'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectingOrder(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCollection}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  تأكيد التسليم والإيداع بالخزينة ✓
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Process Returns */}
        {returningOrder && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#060B18]/75 backdrop-blur-xs">
            <div className="bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-rose-500 rounded-3xl p-5 max-w-md w-full space-y-4 text-right text-[#0C1427] dark:text-[#F7F3EA] shadow-2xl">
              <h4 className="font-black text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <RotateCcw className="w-4 h-4" />
                <span>تسجيل مرتجع للأوردر #{returningOrder.invoiceNumber}</span>
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setReturnType('full');
                    setReturnAmount(returningOrder.paidAmount || returningOrder.finalTotal || 0);
                  }}
                  className={`p-2 rounded-xl border text-center font-bold cursor-pointer ${
                    returnType === 'full' ? 'bg-rose-600 text-white border-rose-400' : 'bg-[#E9E2D4] dark:bg-[#132040]'
                  }`}
                >
                  مرتجع كلي (إلغاء الأوردر)
                </button>
                <button
                  type="button"
                  onClick={() => setReturnType('partial')}
                  className={`p-2 rounded-xl border text-center font-bold cursor-pointer ${
                    returnType === 'partial' ? 'bg-rose-600 text-white border-rose-400' : 'bg-[#E9E2D4] dark:bg-[#132040]'
                  }`}
                >
                  مرتجع جزئي
                </button>
              </div>

              {returnType === 'partial' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#C2410C] dark:text-amber-300 block">
                    المبلغ المردود للعميل ({profile.currencySymbol || 'ج.م'}):
                  </label>
                  <input
                    type="number"
                    value={returnAmount}
                    onChange={(e) => setReturnAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-mono font-bold"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#C2410C] dark:text-amber-300 block">سبب الإرجاع:</label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="مثال: تغيير اللون / مقاس مختلف"
                  className="w-full px-3 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold"
                />
              </div>

              <div className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  id="restock_check"
                  checked={returnRestock}
                  onChange={(e) => setReturnRestock(e.target.checked)}
                  className="rounded accent-[#EA580C] w-4 h-4 cursor-pointer"
                />
                <label htmlFor="restock_check" className="cursor-pointer font-bold">
                  إعادة القطع المسترجعة إلى رصيد مخزون الورشة تلقائياً
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReturningOrder(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReturn}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                >
                  تأكيد تسجيل المرتجع
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Persistent Fixed Bottom Studio Dock (Seamless In-Studio Navigation — Zero Page Jumps) */}
        {!isOrdersOnlyPage && (
          <nav
            aria-label="أدوات استوديو المتجر"
            className="fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF8]/95 dark:bg-[#0B1326]/95 backdrop-blur-md border-t border-[#D4CCBC] dark:border-[#1E2E52] px-1.5 pt-1.5 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
          >
            <div className="max-w-3xl mx-auto grid grid-cols-7 gap-1">
              {studioDockItems.map((dock) => {
                const DockIcon = dock.icon;
                const isActive = activeTab === dock.id;
                return (
                  <button
                    key={dock.id}
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setActiveTab(dock.id);
                    }}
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
        )}

        {/* Full-Screen Unified Theme Store Modal */}
        <UnifiedThemeStoreModal
          isOpen={isThemeStoreOpen}
          onClose={() => setIsThemeStoreOpen(false)}
          activeThemeId={storeConfig.themePreset}
          initialOverrides={storeConfig.customThemeOverrides}
          storeName={profile.brandName || profile.artistName || 'متجري'}
          storeLogo={
            storeConfig.logoArUrl ||
            (profile as any)?.logo_url ||
            profile.logoUrl ||
            profile.logoBase64
          }
          currencySymbol={activeCurrencyMeta.symbol}
          previewProducts={products
            .filter((p) => p.inStore !== false && p.isPublishedInStore !== false)
            .slice(0, 8)
            .map((p) => {
              const pricing = resolveProductOfferPricing(
                p,
                p.sizeVariants?.[0]?.label,
                activeCurrencyMeta.code,
                false
              );
              return {
                id: p.id,
                title: p.productName,
                subtitle: p.storeDescription || p.category || 'قطعة يدوية أصيلة',
                category: p.category || 'منتجات الورشة',
                price: pricing.finalPrice,
                image: p.imageUrl || '/assets/theme-previews/ceramics-craft.jpg',
              };
            })}
          audience="artisan"
          onApplyTheme={async (chosenId, overrides) => {
            const spec = resolveStorefrontTheme(chosenId);
            const nextCfg: ArtisanStoreConfig = {
              ...storeConfig,
              themePreset: chosenId,
              customThemeOverrides: overrides ?? {},
            };
            setStoreConfig(nextCfg);
            saveStoredArtisanStoreConfig(tenantId, nextCfg);
            // Automatically apply the theme's structural grid columns & sync immediately to cloud
            try {
              const curLayout = getLocalWorkshopStoreLayout(tenantId);
              await saveWorkshopStoreLayout(
                tenantId,
                spec.defaultLayoutCols || 2,
                curLayout.productOrder || [],
                profile.email
              );
            } catch {}
            await handleSaveStoreConfigCloud(nextCfg);
            setIsThemeStoreOpen(false);
          }}
        />
      </div>
    </div>
  );
};
