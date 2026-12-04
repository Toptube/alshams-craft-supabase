import React, { useState, useMemo, useEffect } from 'react';
import {
  MarketplaceCartItem,
  CustomerAuthUser,
  InvoiceRecord,
} from '../../types';
import {
  getStoredCart,
  updateCartItemQuantity,
  removeCartItem,
  clearCart,
  calculateShippingRate,
  OFFICIAL_PAYMENT_PHONE,
  OFFICIAL_SUPPORT_PHONE,
  ADVANCE_PAYMENT_MIN_RATIO,
  saveCentralMarketplaceOrder,
  getStoredCustomerSession,
  syncPlatformSettingsFromCloud,
  getClientPrivacyActive,
  estimateDeliveryWindow,
  syncCartPricesWithLiveCatalog,
} from '../../services/marketplaceCartService';
import {
  MarketplaceBuilderConfig,
  MarketCouponConfig,
  getStoredMarketBuilderConfig,
  isClientHiddenForWorkshop,
} from '../../types/marketplaceBuilder';
import {
  ArtisanBundleDealConfig,
  getLocalWorkshopBundlesMap,
  getLocalWorkshopCouponsMap,
} from '../../types/artisanStoreBuilder';
import {
  fromEgpAmount,
  getCurrencyInfo,
  getStoredCustomerDisplayCurrency,
} from '../../lib/currency';
import {
  calculateShoppingWalletRedemption,
  getAccountWalletsLocal,
  loadLoyaltyConfig,
  mutateAccountWalletLocal,
  pointsToEgp,
  syncPublicLoyaltyFromServer,
} from '../../services/loyaltyWalletsService';
import { playSuccessSound, playAlertSound } from '../../lib/sounds';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  X,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Tag,
  CreditCard,
  Truck,
  Phone,
  Sparkles,
  Coins,
  Calendar,
  Gift,
} from 'lucide-react';

interface MarketplaceCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerUser: CustomerAuthUser | null;
  onOpenCustomerAuth: () => void;
  onOrderSuccess: (order: InvoiceRecord) => void;
  checkoutSource?: 'direct_store' | 'marketplace';
  workshopWhatsappPhone?: string;
  workshopBrandName?: string;
}

export const MarketplaceCartModal: React.FC<MarketplaceCartModalProps> = ({
  isOpen,
  onClose,
  customerUser,
  onOpenCustomerAuth,
  onOrderSuccess,
  checkoutSource = 'marketplace',
  workshopWhatsappPhone = '',
  workshopBrandName = '',
}) => {
  const [cartItems, setCartItems] = useState<MarketplaceCartItem[]>(() => {
    try {
      return (getStoredCart() || []).filter((i: any) => i && typeof i === 'object');
    } catch {
      return [];
    }
  });
  const [builderConfig, setBuilderConfig] = useState<MarketplaceBuilderConfig>(() => getStoredMarketBuilderConfig());
  const [isCentralPrivacy, setIsCentralPrivacy] = useState<boolean>(() => getClientPrivacyActive());

  const [governorate, setGovernorate] = useState<string>(customerUser?.governorate || 'القاهرة');
  const [couponCode, setCouponCode] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<MarketCouponConfig | null>(null);
  const [appliedWorkshopScope, setAppliedWorkshopScope] = useState<string | null>(null);
  const [workshopCouponsMap, setWorkshopCouponsMap] = useState<Record<string, MarketCouponConfig[]>>(() =>
    getLocalWorkshopCouponsMap()
  );
  const [workshopBundlesMap, setWorkshopBundlesMap] = useState<Record<string, ArtisanBundleDealConfig>>(() =>
    getLocalWorkshopBundlesMap()
  );
  const [couponError, setCouponError] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'vodafone_cash' | 'instapay'>('instapay');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [copiedNumber, setCopiedNumber] = useState<boolean>(false);
  const [customerCurrency, setCustomerCurrency] = useState<string>(() =>
    getStoredCustomerDisplayCurrency()
  );

  // Guest fields (if customer not logged in)
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestAltPhone, setGuestAltPhone] = useState('');
  const [guestAddress, setGuestAddress] = useState('');
  const [guestAltAddress] = useState('');

  // Form error
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workshopOrderWa, setWorkshopOrderWa] = useState<{
    url: string;
    phone?: string;
    brandName: string;
    autoSent: boolean;
  } | null>(null);
  const [resolvedWorkshopContact, setResolvedWorkshopContact] = useState<{
    workshopId: string;
    phone: string;
    brandName: string;
  } | null>(null);
  const [depositCodeInput, setDepositCodeInput] = useState('');
  const [verifyingDeposit, setVerifyingDeposit] = useState(false);
  const [depositVerifyError, setDepositVerifyError] = useState('');
  const [depositVerifiedDone, setDepositVerifiedDone] = useState(false);

  useEffect(() => {
    const onCloudSynced = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.workshopWhatsappUrl || detail?.workshopPhone) {
        setWorkshopOrderWa((prev) => ({
          url: String(detail.workshopWhatsappUrl || prev?.url || ''),
          phone: String(detail.workshopPhone || prev?.phone || ''),
          brandName: String(detail.workshopBrandName || prev?.brandName || ''),
          autoSent: Boolean(detail.whatsappAutoSent || detail.telegramAutoSent),
        }));
      }
    };
    window.addEventListener('alshams_order_cloud_synced', onCloudSynced);
    return () => window.removeEventListener('alshams_order_cloud_synced', onCloudSynced);
  }, []);
  const [submittedOrder, setSubmittedOrder] = useState<InvoiceRecord | null>(null);
  const [ratesVersion, setRatesVersion] = useState(0);
  const [loyaltyConfig, setLoyaltyConfig] = useState(() => loadLoyaltyConfig());
  const [useShoppingWalletPoints, setUseShoppingWalletPoints] = useState(false);
  const [shoppingWalletBalance, setShoppingWalletBalance] = useState(0);

  useEffect(() => {
    const onBuilderUpdate = (e: any) => {
      if (e?.detail) setBuilderConfig(e.detail);
      else setBuilderConfig(getStoredMarketBuilderConfig());
    };
    const onPrivacyUpdate = (e: any) => {
      if (typeof e?.detail === 'boolean') setIsCentralPrivacy(e.detail);
      else setIsCentralPrivacy(getClientPrivacyActive());
    };
    const onCurrencyUpdate = (e: any) => {
      if (e?.detail) setCustomerCurrency(String(e.detail));
      else setCustomerCurrency(getStoredCustomerDisplayCurrency());
    };
    window.addEventListener('alshams_market_builder_updated', onBuilderUpdate);
    window.addEventListener('alshams_privacy_updated', onPrivacyUpdate);
    window.addEventListener('alshams_customer_currency_updated', onCurrencyUpdate);
    return () => {
      window.removeEventListener('alshams_market_builder_updated', onBuilderUpdate);
      window.removeEventListener('alshams_privacy_updated', onPrivacyUpdate);
      window.removeEventListener('alshams_customer_currency_updated', onCurrencyUpdate);
    };
  }, []);

  // Sync state whenever opened
  useEffect(() => {
    if (isOpen) {
      setSubmittedOrder(null);
      setWorkshopOrderWa(null);
      setFormError('');
      setCouponError('');
      setCustomerCurrency(getStoredCustomerDisplayCurrency());

      syncPlatformSettingsFromCloud()
        .then(() => {
          setRatesVersion((v) => v + 1);
          const freshBuilder = getStoredMarketBuilderConfig();
          setBuilderConfig(freshBuilder);
          setIsCentralPrivacy(getClientPrivacyActive());
        })
        .catch(() => {});

      fetch('/api/store/coupons')
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const localMap = getLocalWorkshopCouponsMap();
          const rawCloud = json?.couponsByWorkshop ?? json?.coupons;
          const cloudMap = rawCloud && typeof rawCloud === 'object' ? rawCloud : {};
          setWorkshopCouponsMap({ ...localMap, ...cloudMap });

          const localBundles = getLocalWorkshopBundlesMap();
          const rawCloudBundles = json?.bundlesByWorkshop;
          const cloudBundles =
            rawCloudBundles && typeof rawCloudBundles === 'object' ? rawCloudBundles : {};
          setWorkshopBundlesMap({ ...localBundles, ...cloudBundles });
        })
        .catch(() => {
          setWorkshopCouponsMap(getLocalWorkshopCouponsMap());
          setWorkshopBundlesMap(getLocalWorkshopBundlesMap());
        });

      try {
        const freshBuilder = getStoredMarketBuilderConfig();
        setBuilderConfig(freshBuilder);
        setIsCentralPrivacy(getClientPrivacyActive());

        const rawItems = getStoredCart() || [];
        const safeItems = Array.isArray(rawItems)
          ? rawItems.filter((i: any) => i && typeof i === 'object')
          : [];
        setCartItems(safeItems);

        // Refresh live prices from cloud whenever checkout opens so artisan price edits reflect instantly
        if (safeItems.length > 0) {
          fetch('/api/marketplace/products', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .then((json: any) => {
              const liveList = Array.isArray(json?.products)
                ? json.products
                : Array.isArray(json)
                ? json
                : [];
              if (liveList.length > 0) {
                const synced = syncCartPricesWithLiveCatalog(liveList);
                setCartItems(synced);
              }
            })
            .catch(() => {});
        }

        const cust = customerUser || getStoredCustomerSession();
        syncPublicLoyaltyFromServer().then(({ config }) => setLoyaltyConfig(config));
        if (cust) {
          const acctKey = cust.phone || cust.email || cust.id || 'customer';
          const localW = getAccountWalletsLocal(acctKey, cust.loyaltyPoints || 0);
          setShoppingWalletBalance(Math.max(localW.shoppingWalletPoints, Number(cust.loyaltyPoints || 0)));
          setGovernorate(cust.governorate || 'القاهرة');
          const welcomeCoupon = freshBuilder.coupons.find(
            (c) => c.active && c.code.trim().toUpperCase() === 'SHAMS5'
          );
          if (welcomeCoupon && freshBuilder.couponsEnabled !== false) {
            setCouponCode('SHAMS5');
            setAppliedCoupon(welcomeCoupon);
            setAppliedWorkshopScope(null);
          }
        } else {
          setShoppingWalletBalance(0);
          setUseShoppingWalletPoints(false);
        }
      } catch (err) {
        console.warn('Error reading cart on open:', err);
        setCartItems([]);
      }
    }
  }, [isOpen, customerUser]);

  // All Hooks declared strictly BEFORE early return
  const subtotal = useMemo(() => {
    if (!Array.isArray(cartItems)) return 0;
    return cartItems.reduce((acc, item: any) => {
      const price = Number(
        item?.price ?? item?.storePrice ?? item?.store_price ?? item?.retailPrice ?? item?.retail_price ?? 0
      );
      const qty = Math.max(1, Number(item?.quantity) || 1);
      return acc + (isNaN(price) ? 0 : price * qty);
    }, 0);
  }, [cartItems]);

  const baseShippingCost = useMemo(() => {
    if (!Array.isArray(cartItems) || cartItems.length === 0) return 0;
    return calculateShippingRate(governorate || 'القاهرة');
  }, [governorate, cartItems, ratesVersion]);

  const isThresholdFreeShipping = Boolean(
    builderConfig.freeShippingThresholdEnabled &&
      builderConfig.freeShippingThresholdAmount > 0 &&
      subtotal >= builderConfig.freeShippingThresholdAmount
  );

  const isCouponFreeShipping = Boolean(appliedCoupon && appliedCoupon.type === 'free_shipping');
  const isProductFreeShipping =
    Array.isArray(cartItems) &&
    cartItems.length > 0 &&
    cartItems.every((i) => i.isFreeShipping === true);

  const shippingCost = useMemo(() => {
    if (!Array.isArray(cartItems) || cartItems.length === 0) return 0;
    if (isThresholdFreeShipping || isCouponFreeShipping || isProductFreeShipping) return 0;
    return baseShippingCost;
  }, [cartItems, isThresholdFreeShipping, isCouponFreeShipping, isProductFreeShipping, baseShippingCost]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon || subtotal <= 0) return 0;
    const eligibleSubtotal = appliedWorkshopScope
      ? cartItems
          .filter((i) => (i.workshopId || 'central') === appliedWorkshopScope)
          .reduce((acc, i: any) => {
            const p = Number(i?.price ?? 0);
            const q = Math.max(1, Number(i?.quantity) || 1);
            return acc + (isNaN(p) ? 0 : p * q);
          }, 0)
      : subtotal;

    if (eligibleSubtotal <= 0) return 0;
    if (appliedCoupon.minOrder && eligibleSubtotal < appliedCoupon.minOrder) return 0;
    if (appliedCoupon.type === 'percent') {
      return Math.round(eligibleSubtotal * (Math.max(0, appliedCoupon.value) / 100));
    }
    if (appliedCoupon.type === 'fixed') {
      return Math.min(eligibleSubtotal, Math.max(0, Math.round(appliedCoupon.value)));
    }
    if (appliedCoupon.type === 'bogo') {
      const buyQ = Math.max(1, Number(appliedCoupon.buyQty) || 2);
      const freeQ = Math.max(1, Number(appliedCoupon.freeQty) || 1);
      const groupSize = buyQ + freeQ;
      const scopedItems = appliedWorkshopScope
        ? cartItems.filter((i) => (i.workshopId || 'central') === appliedWorkshopScope)
        : cartItems;
      const unitPrices: number[] = [];
      scopedItems.forEach((i: any) => {
        const p = Number(i?.price ?? 0);
        const q = Math.max(1, Number(i?.quantity) || 1);
        if (!isNaN(p) && p > 0) {
          for (let k = 0; k < q; k += 1) unitPrices.push(p);
        }
      });
      unitPrices.sort((a, b) => a - b);
      const freeCount = Math.floor(unitPrices.length / groupSize) * freeQ;
      if (freeCount <= 0) return 0;
      const bogoDiscount = unitPrices.slice(0, freeCount).reduce((sum, p) => sum + p, 0);
      return Math.min(eligibleSubtotal, Math.round(bogoDiscount));
    }
    return 0;
  }, [appliedCoupon, appliedWorkshopScope, cartItems, subtotal]);

  const bundleDiscountsBreakdown = useMemo(() => {
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      return { total: 0, matchedWorkshops: [] as { workshopId: string; amount: number; minQty: number }[] };
    }
    const perWorkshop = new Map<string, { qty: number; subtotal: number }>();
    cartItems.forEach((item: any) => {
      const wid = item?.workshopId || 'central';
      const qty = Math.max(1, Number(item?.quantity) || 1);
      const price = Number(item?.price ?? item?.storePrice ?? item?.store_price ?? 0) || 0;
      const prev = perWorkshop.get(wid) || { qty: 0, subtotal: 0 };
      perWorkshop.set(wid, { qty: prev.qty + qty, subtotal: prev.subtotal + price * qty });
    });

    let total = 0;
    const matchedWorkshops: { workshopId: string; amount: number; minQty: number }[] = [];
    perWorkshop.forEach((stats, wid) => {
      const bundle = workshopBundlesMap[wid];
      if (!bundle || !bundle.enabled) return;
      const minQ = Math.max(2, Number(bundle.minQuantity) || 2);
      if (stats.qty < minQ || stats.subtotal <= 0) return;
      let amt = 0;
      if (bundle.discountType === 'percent') {
        amt = Math.round(stats.subtotal * (Math.min(80, Math.max(0, Number(bundle.discountValue) || 0)) / 100));
      } else {
        amt = Math.min(stats.subtotal, Math.max(0, Math.round(Number(bundle.discountValue) || 0)));
      }
      if (amt > 0) {
        total += amt;
        matchedWorkshops.push({ workshopId: wid, amount: amt, minQty: minQ });
      }
    });

    return { total, matchedWorkshops };
  }, [cartItems, workshopBundlesMap]);

  const totalBundleDiscount = bundleDiscountsBreakdown.total;
  const shoppingRedemption = useMemo(
    () =>
      calculateShoppingWalletRedemption({
        cartSubtotalEgp: Math.max(0, subtotal - discountAmount - totalBundleDiscount),
        walletPoints: shoppingWalletBalance,
        walletType: 'shopping_wallet',
        config: loyaltyConfig,
      }),
    [subtotal, discountAmount, totalBundleDiscount, shoppingWalletBalance, loyaltyConfig]
  );
  const appliedShoppingPointsDiscount =
    useShoppingWalletPoints && shoppingRedemption.allowed ? shoppingRedemption.discountEgp : 0;
  const appliedShoppingPointsUsed =
    useShoppingWalletPoints && shoppingRedemption.allowed ? shoppingRedemption.maxRedeemablePoints : 0;

  const finalTotal = Math.max(
    0,
    subtotal - discountAmount - totalBundleDiscount - appliedShoppingPointsDiscount + shippingCost
  );
  const advancePaymentAmount = Math.round(finalTotal * ADVANCE_PAYMENT_MIN_RATIO);
  const remainingAtDelivery = Math.max(0, finalTotal - advancePaymentAmount);

  const estimatedLoyaltyPoints = useMemo(() => {
    if (!loyaltyConfig.enabled && !builderConfig.loyalty?.enabled) return 0;
    const per100 = Math.max(1, Number(loyaltyConfig.earningRules.verifiedOrderPer100Egp) || 2);
    return Math.floor((finalTotal / 100) * per100);
  }, [finalTotal, loyaltyConfig, builderConfig.loyalty]);

  const primaryWorkshopId = cartItems[0]?.workshopId || 'central';
  const isOrderClientHidden = useMemo(
    () => isClientHiddenForWorkshop(builderConfig, primaryWorkshopId, isCentralPrivacy),
    [builderConfig, primaryWorkshopId, isCentralPrivacy]
  );

  // Always fetch the exact Artisan's live phone & brand name from cloud for primaryWorkshopId
  // so direct orders (both Direct Storefront and Marketplace when privacy is OFF) NEVER pay the wrong number!
  useEffect(() => {
    if (!isOpen || !primaryWorkshopId || primaryWorkshopId === 'central') return;
    let cancelled = false;
    fetch(`/api/store/${encodeURIComponent(primaryWorkshopId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.workshop) return;
        const ws = json.workshop;
        const sc = ws.storeConfig && typeof ws.storeConfig === 'object' ? ws.storeConfig : {};
        const livePhone = String(
          sc?.socialLinks?.whatsapp || sc?.socialLinks?.phone || ws.phone || ''
        ).trim();
        const liveBrand = String(ws.brandName || ws.artistName || '').trim();
        if (livePhone || liveBrand) {
          setResolvedWorkshopContact({
            workshopId: primaryWorkshopId,
            phone: livePhone,
            brandName: liveBrand,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, primaryWorkshopId]);

  // Strict Payment Routing Rule:
  // - When Client Privacy is OFF (!isOrderClientHidden): ALWAYS pay the Artisan's own phone/wallet!
  // - ONLY when Client Privacy is ON (isOrderClientHidden === true): pay Al-Shamsawya official escrow phone!
  const matchedFetchedPhone =
    resolvedWorkshopContact && resolvedWorkshopContact.workshopId === primaryWorkshopId
      ? resolvedWorkshopContact.phone
      : '';
  const matchedFetchedBrand =
    resolvedWorkshopContact && resolvedWorkshopContact.workshopId === primaryWorkshopId
      ? resolvedWorkshopContact.brandName
      : '';
  const resolvedArtisanPhone = String(
    workshopOrderWa?.phone ||
      matchedFetchedPhone ||
      (checkoutSource === 'direct_store' ? workshopWhatsappPhone : '') ||
      ''
  ).trim();
  const useArtisanDirectPayment = !isOrderClientHidden && Boolean(resolvedArtisanPhone.replace(/\D+/g, ''));
  const activePaymentPhone = useArtisanDirectPayment ? resolvedArtisanPhone : OFFICIAL_PAYMENT_PHONE;
  const activePaymentRecipientName = useArtisanDirectPayment
    ? `متجر ${matchedFetchedBrand || workshopBrandName || workshopOrderWa?.brandName || 'الفنان'}`
    : 'منظومة الشمساوية للدفع المعتمد';
  const formatWaIntlDigits = (raw: string): string => {
    const d = String(raw || '').replace(/\D+/g, '');
    if (!d) return '';
    if (d.startsWith('00')) return d.slice(2);
    if (d.startsWith('20') && d.length >= 11) return d;
    if (d.startsWith('01') && d.length === 11) return `2${d}`;
    if (d.length === 10 && d.startsWith('1')) return `20${d}`;
    return d.length >= 10 ? d : '';
  };

  const deliveryEstimate = useMemo(() => {
    if (builderConfig.estimatedDelivery?.enabled === false) return null;
    return estimateDeliveryWindow(
      governorate || 'القاهرة',
      builderConfig.estimatedDelivery?.productionDaysMin ?? 3,
      builderConfig.estimatedDelivery?.productionDaysMax ?? 5,
      builderConfig.estimatedDelivery?.upperEgyptExtraDays ?? 2
    );
  }, [governorate, builderConfig.estimatedDelivery]);

  if (!isOpen) return null;

  const handleUpdateQty = (itemId: string, delta: number) => {
    const item = cartItems.find((i) => i.id === itemId);
    if (!item) return;
    const newQty = item.quantity + delta;
    const updated = updateCartItemQuantity(itemId, newQty);
    setCartItems(updated);
  };

  const handleRemoveItem = (itemId: string) => {
    const updated = removeCartItem(itemId);
    setCartItems(updated);
  };

  const handleClearAll = () => {
    clearCart();
    setCartItems([]);
  };

  const handleApplyCoupon = () => {
    setCouponError('');
    const normalizedInput = couponCode.trim().toUpperCase();
    if (!normalizedInput) {
      setCouponError('يرجى إدخال كود الخصم أولاً.');
      return;
    }

    // 1. Check Super Admin central coupons
    const centralMatched = (builderConfig.coupons || []).find(
      (c) => c.active && c.code.trim().toUpperCase() === normalizedInput
    );

    if (centralMatched) {
      if (centralMatched.endsAt && new Date(centralMatched.endsAt).getTime() < Date.now()) {
        setAppliedCoupon(null);
        setAppliedWorkshopScope(null);
        setCouponError('انتهت صلاحية هذا الكود.');
        playAlertSound();
        return;
      }
      if (centralMatched.minOrder && subtotal < centralMatched.minOrder) {
        setAppliedCoupon(null);
        setAppliedWorkshopScope(null);
        setCouponError(
          `الحد الأدنى لتفعيل هذا الكود هو ${centralMatched.minOrder.toLocaleString('ar-EG')} ج.م`
        );
        playAlertSound();
        return;
      }
      if (centralMatched.type === 'bogo') {
        const need = Math.max(1, Number(centralMatched.buyQty) || 2) + Math.max(1, Number(centralMatched.freeQty) || 1);
        const totalQty = cartItems.reduce((acc, i) => acc + Math.max(1, Number(i.quantity) || 1), 0);
        if (totalQty < need) {
          setAppliedCoupon(null);
          setAppliedWorkshopScope(null);
          setCouponError(`عرض اشتري وخذ مجاناً يتطلب وجود ${need} قطع على الأقل بالسلة.`);
          playAlertSound();
          return;
        }
      }
      setAppliedCoupon(centralMatched);
      setAppliedWorkshopScope(null);
      playSuccessSound();
      return;
    }

    // 2. Check Artisan Workshop-specific coupons for items in cart
    const workshopIdsInCart = Array.from(
      new Set(cartItems.map((i) => i.workshopId).filter((w): w is string => Boolean(w)))
    );
    let matchedWorkshopId: string | null = null;
    let workshopMatched: MarketCouponConfig | undefined;

    for (const wid of workshopIdsInCart) {
      const list = workshopCouponsMap[wid] || [];
      const found = list.find((c) => c.active && c.code.trim().toUpperCase() === normalizedInput);
      if (found) {
        matchedWorkshopId = wid;
        workshopMatched = found;
        break;
      }
    }

    if (!workshopMatched || !matchedWorkshopId) {
      setAppliedCoupon(null);
      setAppliedWorkshopScope(null);
      setCouponError('كود الخصم غير صحيح أو لا ينطبق على المنتجات المختارة بالسلة.');
      playAlertSound();
      return;
    }

    if (workshopMatched.endsAt && new Date(workshopMatched.endsAt).getTime() < Date.now()) {
      setAppliedCoupon(null);
      setAppliedWorkshopScope(null);
      setCouponError('انتهت صلاحية كوبون الورشة.');
      playAlertSound();
      return;
    }

    const workshopScopedItems = cartItems.filter((i) => (i.workshopId || 'central') === matchedWorkshopId);
    const workshopSub = workshopScopedItems.reduce(
      (acc, i: any) => acc + (Number(i?.price) || 0) * Math.max(1, Number(i?.quantity) || 1),
      0
    );

    if (workshopMatched.minOrder && workshopSub < workshopMatched.minOrder) {
      setAppliedCoupon(null);
      setAppliedWorkshopScope(null);
      setCouponError(
        `الحد الأدنى لتفعيل كوبون الورشة هو ${workshopMatched.minOrder.toLocaleString('ar-EG')} ج.م من منتجات الورشة`
      );
      playAlertSound();
      return;
    }

    if (workshopMatched.type === 'bogo') {
      const need = Math.max(1, Number(workshopMatched.buyQty) || 2) + Math.max(1, Number(workshopMatched.freeQty) || 1);
      const totalQty = workshopScopedItems.reduce((acc, i) => acc + Math.max(1, Number(i.quantity) || 1), 0);
      if (totalQty < need) {
        setAppliedCoupon(null);
        setAppliedWorkshopScope(null);
        setCouponError(`عرض اشتري وخذ مجاناً يتطلب ${need} قطع على الأقل من منتجات هذه الورشة.`);
        playAlertSound();
        return;
      }
    }

    setAppliedCoupon(workshopMatched);
    setAppliedWorkshopScope(matchedWorkshopId);
    playSuccessSound();
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setAppliedWorkshopScope(null);
    setCouponCode('');
    setCouponError('');
  };

  const handleCopyPaymentPhone = () => {
    navigator.clipboard.writeText(activePaymentPhone);
    setCopiedNumber(true);
    playSuccessSound();
    setTimeout(() => setCopiedNumber(false), 2500);
  };

  const handleVerifyDepositCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittedOrder) return;
    setDepositVerifyError('');
    const cleanCode = depositCodeInput.replace(/\D+/g, '').trim();
    if (cleanCode.length < 4) {
      setDepositVerifyError('يرجى إدخال كود التأكيد المكون من 6 أرقام المستلم من صاحب المتجر.');
      playAlertSound();
      return;
    }
    setVerifyingDeposit(true);
    try {
      const res = await fetch('/api/marketplace/orders/verify-deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: submittedOrder.id,
          orderNumber: submittedOrder.invoiceNumber,
          code: cleanCode,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setDepositVerifyError(
          data?.error || 'كود تأكيد العربون غير صحيح. تأكد من الكود المرسل لك من صاحب المتجر.'
        );
        playAlertSound();
        return;
      }

      const verifiedPaid = Number(data.depositPaid ?? submittedOrder.requiredDepositAmount ?? submittedOrder.advancePaymentAmount ?? 0);
      const verifiedRem = Number(data.remainingAmount ?? Math.max(0, (submittedOrder.finalTotal || 0) - verifiedPaid));
      setSubmittedOrder((prev) =>
        prev
          ? {
              ...prev,
              paidAmount: verifiedPaid,
              remainingAmount: verifiedRem,
              advancePaymentConfirmed: true,
              status: 'confirmed',
              marketplaceStatus: 'in_production',
            }
          : prev
      );
      setDepositVerifiedDone(true);
      playSuccessSound();
    } catch {
      setDepositVerifyError('تعذر التحقق من الكود حالياً، يرجى المحاولة مرة أخرى.');
      playAlertSound();
    } finally {
      setVerifyingDeposit(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (cartItems.length === 0) {
      setFormError('سلة المشتريات فارغة، يرجى إضافة قطع للسلة أولاً.');
      return;
    }

    const clientName = customerUser?.name || guestName.trim();
    const clientPhone = customerUser?.phone || guestPhone.trim();
    const clientAltPhone = customerUser?.alternatePhone || guestAltPhone.trim();
    const clientAddress = customerUser?.detailedAddress || guestAddress.trim();
    const clientAltAddress = customerUser?.alternateAddress || guestAltAddress.trim();

    if (!clientName) {
      setFormError('يرجى إدخال اسم المستلم بالكامل.');
      return;
    }
    if (!clientPhone || clientPhone.length < 10) {
      setFormError('يرجى إدخال رقم هاتف صحيح لضمان سرعة التواصل والتسليم.');
      return;
    }
    if (!clientAddress) {
      setFormError('يرجى كتابة عنوان التوصيل بالتفصيل (المنطقة، الشارع، رقم العقار).');
      return;
    }

    setIsSubmitting(true);
    try {
      const orderNum = 'SHAMS-' + Math.floor(10000 + Math.random() * 90000);
      const targetDays = builderConfig.estimatedDelivery?.productionDaysMax ?? 5;
      const targetDate =
        deliveryEstimate?.isoTarget ||
        new Date(Date.now() + targetDays * 864e5).toISOString().split('T')[0];

      const couponParts: string[] = [];
      if (appliedCoupon) {
        couponParts.push(
          `${appliedCoupon.code} (${
            appliedCoupon.type === 'free_shipping'
              ? 'شحن مجاني'
              : appliedCoupon.type === 'percent'
              ? `${appliedCoupon.value}%`
              : `${appliedCoupon.value} ج.م`
          })`
        );
      }
      if (totalBundleDiscount > 0) {
        couponParts.push(`خصم باقة الورش (-${totalBundleDiscount} ج.م)`);
      }
      if (appliedShoppingPointsDiscount > 0 && appliedShoppingPointsUsed > 0) {
        couponParts.push(
          `محفظة التسوق (-${appliedShoppingPointsDiscount} ج.م / ${appliedShoppingPointsUsed} نقطة — مموّل من المنصة)`
        );
      }
      const couponLabel = couponParts.length > 0 ? couponParts.join(' + ') : undefined;

      const newOrder: InvoiceRecord = {
        id: 'ord_' + Date.now(),
        invoiceNumber: orderNum,
        customerName: clientName,
        customerPhone: clientPhone,
        alternatePhone: clientAltPhone || undefined,
        governorate,
        detailedAddress: clientAddress,
        alternateAddress: clientAltAddress || undefined,
        workshopId: primaryWorkshopId,
        tenantId: primaryWorkshopId,
        items: cartItems.map((ci) => ({
          id: ci.id,
          productId: ci.productId,
          productName: ci.productName,
          quantity: ci.quantity,
          unitPrice: ci.price,
          totalPrice: ci.price * ci.quantity,
          unit: 'قطعة',
          imageUrl: ci.imageUrl || (ci as any).image_url || undefined,
          color: ci.selectedColor,
          size: ci.selectedSize,
          notes: ci.customNotes,
        })),
        subtotal,
        discount: discountAmount + totalBundleDiscount + appliedShoppingPointsDiscount,
        couponApplied: couponLabel,
        shipping: shippingCost,
        shippingCost,
        finalTotal,
        totalAmount: finalTotal,
        // STRICT ACCOUNTING: Never mark deposit as paid or deduct from remainingAmount before verified 6-digit code!
        advancePaymentAmount,
        requiredDepositAmount: advancePaymentAmount,
        remainingAmount: finalTotal,
        paidAmount: 0,
        paymentMethod,
        advancePaymentMethod: paymentMethod,
        advancePaymentTransactionId: transactionRef.trim() || undefined,
        advancePaymentConfirmed: false,
        status: advancePaymentAmount > 0 ? 'pending_deposit' : 'pending',
        marketplaceStatus: 'pending_approval',
        targetDeliveryDate: targetDate,
        productionDaysRemaining: targetDays,
        isClientDataHiddenFromArtisan: isOrderClientHidden,
        isGuest: !customerUser,
        loyaltyPointsEarned: estimatedLoyaltyPoints,
        orderSource: checkoutSource,
        notes: cartItems.map((i) => i.customNotes).filter(Boolean).join(' | ') || undefined,
        date: new Date().toISOString(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      setDepositCodeInput('');
      setDepositVerifyError('');
      setDepositVerifiedDone(advancePaymentAmount <= 0);
      const syncResult = await saveCentralMarketplaceOrder(newOrder);

      // Build instant 1-click WhatsApp link to send deposit receipt directly to Artisan (when !isOrderClientHidden)
      const effectiveArtisanPhone =
        (syncResult?.workshopPhone && String(syncResult.workshopPhone).trim()) ||
        resolvedArtisanPhone ||
        workshopWhatsappPhone;
      const effectiveArtisanBrand =
        (syncResult?.workshopBrandName && String(syncResult.workshopBrandName).trim()) ||
        workshopBrandName ||
        'الشمساوية';
      const cleanWsIntl = formatWaIntlDigits(effectiveArtisanPhone);
      if (cleanWsIntl && !isOrderClientHidden) {
        const itemsText = (newOrder.items || [])
          .slice(0, 6)
          .map((it) => `• ${it.productName} ×${it.quantity} (${it.totalPrice} ج.م)`)
          .join('\n');
        const instantMsg = [
          `السلام عليكم ☀️`,
          `أرسلت طلباً جديداً من متجر ${effectiveArtisanBrand}`,
          `🔢 رقم الطلب: #${orderNum}`,
          `👤 العميل: ${clientName}`,
          `📞 الهاتف: ${clientPhone}`,
          `📍 المحافظة: ${governorate}`,
          `🏠 العنوان: ${clientAddress}`,
          `📦 القطع:\n${itemsText}`,
          `💰 الإجمالي: ${Math.round(finalTotal).toLocaleString('en-US')} ج.م`,
          advancePaymentAmount > 0
            ? `💳 قيمة العربون المطلوب (33%): ${Math.round(advancePaymentAmount).toLocaleString('en-US')} ج.م — مرفق إيصال التحويل لاستلام كود تأكيد الطلب.`
            : '',
        ]
          .filter(Boolean)
          .join('\n');
        setWorkshopOrderWa({
          url: syncResult?.workshopWhatsappUrl || `https://wa.me/${cleanWsIntl}?text=${encodeURIComponent(instantMsg)}`,
          phone: effectiveArtisanPhone,
          brandName: effectiveArtisanBrand,
          autoSent: Boolean(syncResult?.telegramAutoSent || syncResult?.whatsappAutoSent),
        });
      }

      if (customerUser && appliedShoppingPointsUsed > 0) {
        const acctKey = customerUser.phone || customerUser.email || customerUser.id || 'customer';
        mutateAccountWalletLocal({
          accountId: acctKey,
          walletType: 'shopping_wallet',
          type: 'debit',
          points: appliedShoppingPointsUsed,
          reasonAr: `خصم فوري على الطلب #${orderNum} (مموّل من المنصة دون خصم من ربح الفنان)`,
          referenceId: orderNum,
          config: loyaltyConfig,
        });
      }
      clearCart();
      setCartItems([]);
      setSubmittedOrder(newOrder);
      playSuccessSound();
      onOrderSuccess(newOrder);
    } catch (err) {
      console.error('Order creation error:', err);
      setFormError('حدث خطأ أثناء حفظ الطلبية، يرجى المحاولة ثانية.');
      playAlertSound();
    } finally {
      setIsSubmitting(false);
    }
  };

  const governorates = [
    'القاهرة',
    'الجيزة',
    'الإسكندرية',
    'القليوبية',
    'المنوفية',
    'الغربية',
    'الدقهلية',
    'الشرقية',
    'كفر الشيخ',
    'البحيرة',
    'دمياط',
    'بورسعيد',
    'الإسماعيلية',
    'السويس',
    'الفيوم',
    'بني سويف',
    'المنيا',
    'أسيوط',
    'سوهاج',
    'قنا',
    'الأقصر',
    'أسوان',
    'البحر الأحمر',
    'جنوب سيناء',
    'شمال سيناء',
    'مطروح',
    'الوادي الجديد',
  ];

  const activeShippingNotice = isOrderClientHidden
    ? builderConfig.shippingModeNotices?.platformShippingMessage
    : builderConfig.shippingModeNotices?.workshopShippingMessage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#060B18]/75 backdrop-blur-md animate-in fade-in" dir="rtl">
      <div className="bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-[#D4CCBC] dark:border-[#EA580C]/45 rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto text-right shadow-2xl p-5 sm:p-6 space-y-5 text-[#0C1427] dark:text-[#F7F3EA] relative">
        {/* Close Button (✕) */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 w-9 h-9 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center transition cursor-pointer"
          title="إغلاق السلة"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4CCBC] dark:border-[#22355E] pb-3 pl-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E9E2D4] to-[#F5DFC6] dark:from-[#EA580C]/25 dark:to-[#F59E0B]/15 border border-[#EA580C]/35 text-[#C2410C] dark:text-amber-300 flex items-center justify-center shadow-md">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#0C1427] dark:text-amber-300">
                {checkoutSource === 'direct_store'
                  ? 'سلة مشترياتك من متجر الورشة المباشر'
                  : 'سلة مشترياتك في سوق الشمساوية'}
              </h3>
              <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                {cartItems.length} قطعة مختارة بعناية ومضمونة من منظومة الشمساوية
              </p>
            </div>
          </div>

          {cartItems.length > 0 && !submittedOrder && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-bold text-rose-600 dark:text-rose-300 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>تفريغ السلة</span>
            </button>
          )}
        </div>

        {/* Post-Order Screen: 2 Distinct States (Awaiting Deposit Verification Code vs Confirmed) */}
        {submittedOrder ? (
          (() => {
            const reqDep = Number(submittedOrder.requiredDepositAmount ?? submittedOrder.advancePaymentAmount ?? 0);
            const isVerified = Boolean(depositVerifiedDone || submittedOrder.advancePaymentConfirmed || reqDep <= 0);
            const paidSoFar = isVerified ? Number(submittedOrder.paidAmount ?? reqDep) : 0;
            const remainingNow = isVerified
              ? Math.max(0, Number(submittedOrder.finalTotal || 0) - paidSoFar)
              : Number(submittedOrder.finalTotal || 0);
            const expectedRemAfterDeposit = Math.max(0, Number(submittedOrder.finalTotal || 0) - reqDep);
            const directArtisan = !submittedOrder.isClientDataHiddenFromArtisan && Boolean(activePaymentPhone);
            const waTargetDigits = directArtisan
              ? formatWaIntlDigits(activePaymentPhone)
              : formatWaIntlDigits(OFFICIAL_SUPPORT_PHONE);
            const receiptWaHref =
              workshopOrderWa?.url && directArtisan
                ? workshopOrderWa.url
                : `https://wa.me/${waTargetDigits}?text=${encodeURIComponent(
                    [
                      `السلام عليكم.. أرسلت طلباً برقم #${submittedOrder.invoiceNumber}`,
                      `👤 العميل: ${submittedOrder.customerName} (${submittedOrder.customerPhone})`,
                      `📍 المحافظة: ${submittedOrder.governorate || 'القاهرة'}`,
                      `💰 الإجمالي: ${submittedOrder.finalTotal} ج.م`,
                      reqDep > 0
                        ? `💳 قيمة العربون المطلوب (33%): ${reqDep} ج.م — سأرسل لك إيصال التحويل الآن لاستلام كود تأكيد سداد العربون.`
                        : `أرغب في تأكيد الطلب والمتابعة.`,
                    ].join('\n')
                  )}`;

            return (
              <div
                className={`p-5 sm:p-6 rounded-3xl border-2 text-center space-y-4 ${
                  isVerified
                    ? 'bg-gradient-to-b from-emerald-50 to-[#F2ECE1] dark:from-emerald-950/40 dark:to-[#060B18] border-emerald-500'
                    : 'bg-gradient-to-b from-amber-50 to-[#F2ECE1] dark:from-amber-950/35 dark:to-[#060B18] border-amber-500'
                }`}
              >
                <div
                  className={`w-16 h-16 rounded-full border-2 flex items-center justify-center mx-auto text-2xl shadow-xl ${
                    isVerified
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {isVerified ? '✓' : '⏳'}
                </div>

                <div className="space-y-1">
                  <span
                    className={`px-3 py-1 rounded-full border text-xs font-mono font-bold ${
                      isVerified
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-400/40'
                        : 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-400/60'
                    }`}
                  >
                    رقم الطلبية: #{submittedOrder.invoiceNumber}
                  </span>
                  <h4 className="text-lg sm:text-xl font-black text-[#0C1427] dark:text-[#F7F3EA] pt-1">
                    {isVerified
                      ? 'تم تأكيد سداد العربون واعتماد طلبك نهائياً! ✅✨'
                      : 'تم تسجيل الطلب — بانتظار تحويل العربون وإدخال كود التأكيد ⏳'}
                  </h4>
                  <p className="text-xs text-[#334155] dark:text-[#CBD5E1] max-w-lg mx-auto leading-relaxed">
                    {isVerified
                      ? 'تم خصم العربون من الفاتورة بنجاح وبدأ المتجر الآن في تجهيز طلبك بأعلى جودة.'
                      : 'تم إرسال تفاصيل طلبك لصاحب المتجر الآن. لحماية حقك وحق الفنان، لا يُخصم العربون ولا يبدأ التجهيز إلا بعد تحويل العربون واستلام كود التأكيد (6 أرقام) وإدخاله بالأسفل.'}
                  </p>
                  {Number(submittedOrder.loyaltyPointsEarned) > 0 && (
                    <p className="text-xs font-black text-[#C2410C] dark:text-[#FBBF24] pt-1">
                      🎁 نقاط الولاء عند إتمام الطلب: +{submittedOrder.loyaltyPointsEarned} نقطة
                    </p>
                  )}
                </div>

                {/* Accurate Financial Summary Box */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs text-right">
                  <div>
                    <span className="text-[#334155] dark:text-[#CBD5E1] block text-[11px]">إجمالي الفاتورة:</span>
                    <span className="font-mono text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                      {submittedOrder.finalTotal} ج.م
                    </span>
                  </div>
                  <div className="sm:border-r sm:border-[#D4CCBC] dark:sm:border-[#22355E] sm:pr-3">
                    <span className="text-[#C2410C] dark:text-amber-400 block text-[11px] font-bold">
                      العربون المطلوب (33%):
                    </span>
                    <span className="font-mono text-base font-black text-[#EA580C] dark:text-amber-300">
                      {reqDep} ج.م
                    </span>
                    <span
                      className={`block text-[10px] font-black mt-0.5 ${
                        isVerified ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isVerified ? '✓ تم التأكيد والسداد' : '❌ لم يُسدد بعد'}
                    </span>
                  </div>
                  <div className="sm:border-r sm:border-[#D4CCBC] dark:sm:border-[#22355E] sm:pr-3">
                    <span className="text-emerald-700 dark:text-emerald-400 block text-[11px] font-bold">
                      {isVerified ? 'المتبقي عند الاستلام:' : 'المتبقي حالياً:'}
                    </span>
                    <span className="font-mono text-base font-black text-emerald-700 dark:text-emerald-300">
                      {remainingNow} ج.م
                    </span>
                    {!isVerified && reqDep > 0 && (
                      <span className="block text-[10px] text-[#475569] dark:text-[#94A3B8] mt-0.5">
                        سيصبح {expectedRemAfterDeposit} ج.م بعد تأكيد العربون
                      </span>
                    )}
                  </div>
                </div>

                {/* Phase 1: Artisan Wallet / WhatsApp + 6-Digit Verification Code Input */}
                {!isVerified && reqDep > 0 && (
                  <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-amber-400/70 dark:border-amber-500/45 text-right space-y-3.5">
                    <div className="space-y-1.5">
                      <p className="text-xs font-black text-[#9A3412] dark:text-amber-300">
                        الخطوة 1: حوّل العربون ({reqDep} ج.م) وأرسل الإيصال على واتساب {activePaymentRecipientName}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-[#EA580C]" />
                          <span className="text-xs font-bold text-[#0C1427] dark:text-[#CBD5E1]">
                            {useArtisanDirectPayment ? 'رقم محفظة / واتساب المتجر:' : 'رقم التحويل المعتمد:'}
                          </span>
                          <span className="font-mono text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]" dir="ltr">
                            {activePaymentPhone}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyPaymentPhone}
                          className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedNumber ? 'تم النسخ ✓' : 'نسخ الرقم'}</span>
                        </button>
                      </div>
                      <a
                        href={receiptWaHref}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition"
                      >
                        <span>
                          إرسال إيصال العربون لواتساب {useArtisanDirectPayment ? (workshopBrandName || 'المتجر') : 'خدمة العملاء'} واستلام كود التأكيد 📲
                        </span>
                      </a>
                    </div>

                    <form onSubmit={handleVerifyDepositCode} className="pt-3 border-t border-[#D4CCBC] dark:border-[#22355E] space-y-2.5">
                      <label className="block text-xs font-black text-[#0C1427] dark:text-amber-200">
                        الخطوة 2: أدخل كود تأكيد سداد العربون (6 أرقام) الذي أرسله لك {useArtisanDirectPayment ? 'صاحب المتجر' : 'فريق المتابعة'}:
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={6}
                          value={depositCodeInput}
                          onChange={(e) => {
                            setDepositCodeInput(e.target.value.replace(/\D+/g, '').slice(0, 6));
                            if (depositVerifyError) setDepositVerifyError('');
                          }}
                          placeholder="مثال: 482915"
                          className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#132040] border-2 border-amber-400 dark:border-amber-500/60 text-center font-mono text-lg font-black tracking-[0.25em] text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-emerald-600"
                        />
                        <button
                          type="submit"
                          disabled={verifyingDeposit || depositCodeInput.length < 4}
                          className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{verifyingDeposit ? 'جاري التحقق...' : 'تأكيد الكود واعتماد الطلب نهائياً'}</span>
                        </button>
                      </div>
                      {depositVerifyError && (
                        <p className="text-[11px] font-black text-rose-700 dark:text-rose-400">
                          {depositVerifyError}
                        </p>
                      )}
                      <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
                        ⚠️ تنبيه: إذا أغلقت هذه النافذة قبل إدخال كود التأكيد، سيظل الطلب في حالة «بانتظار العربون (غير مسدد)» ويمكن لصاحب المتجر أيضاً تأكيده مباشرة فور استلام التحويل.
                      </p>
                    </form>
                  </div>
                )}

                {/* Direct Contact Footer (Artisan when direct, Platform Support ONLY when client data is hidden) */}
                {isVerified && (
                  <div className="p-3.5 rounded-2xl bg-[#E9E2D4] dark:bg-emerald-950/30 border border-[#D4CCBC] dark:border-emerald-500/30 text-xs text-[#0C1427] dark:text-[#CBD5E1] space-y-2">
                    <div className="flex items-center justify-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
                      <Phone className="w-4 h-4" />
                      <span>
                        {useArtisanDirectPayment
                          ? `واتساب المتجر للمتابعة: ${activePaymentPhone}`
                          : `واتساب خدمة العملاء والمتابعة: ${OFFICIAL_SUPPORT_PHONE}`}
                      </span>
                    </div>
                    <a
                      href={receiptWaHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition"
                    >
                      <span>
                        {useArtisanDirectPayment
                          ? `مراسلة متجر ${workshopBrandName || 'الفنان'} على واتساب 📲`
                          : 'متابعة الطلب مع خدمة العملاء على واتساب 📲'}
                      </span>
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black text-xs cursor-pointer"
                >
                  {isVerified ? 'متابعة تصفح المتجر 🛍️' : 'إغلاق (والاحتفاظ بالطلب بانتظار العربون)'}
                </button>
              </div>
            );
          })()
        ) : cartItems.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
            <ShoppingBag className="w-12 h-12 mx-auto text-[#EA580C]/70" />
            <h4 className="text-sm font-black text-[#0C1427] dark:text-amber-200">سلة مشترياتك فارغة حالياً</h4>
            <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
              تصفح المشغولات اليدوية والديكورية الفاخرة وأضف لمستك الفنية لمنزلك!
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black text-xs cursor-pointer"
            >
              اكتشف المعروضات الآن ✨
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="space-y-5">
            {/* 1. Items List */}
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {cartItems.map((item, idx) => {
                if (!item) return null;
                const itemId = item.id || `cart_item_${idx}`;
                const itemName = item.productName || (item as any).product_name || 'مشغولة يدوية فاخرة';
                const itemPrice = Number(
                  item.price ?? (item as any).store_price ?? (item as any).storePrice ?? (item as any).retail_price ?? (item as any).retailPrice ?? 0
                );
                const itemQty = Math.max(1, Number(item.quantity) || 1);
                const itemImg = item.imageUrl || (item as any).image_url || null;

                return (
                  <div
                    key={itemId}
                    className="p-3.5 rounded-2xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E9E2D4] dark:bg-[#060B18] border border-[#D4CCBC] dark:border-[#22355E] shrink-0">
                        {itemImg ? (
                          <img src={itemImg} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#EA580C] dark:text-amber-400">
                            <ShoppingBag className="w-6 h-6" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <h4 className="font-black text-[#0C1427] dark:text-[#F7F3EA] truncate text-xs sm:text-sm">
                          {itemName}
                        </h4>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#334155] dark:text-[#CBD5E1]">
                          {item.selectedColor && (
                            <span className="px-2 py-0.5 rounded-md bg-[#E9E2D4] dark:bg-amber-500/10 border border-[#D4CCBC] dark:border-amber-500/20">
                              اللون: {item.selectedColor}
                            </span>
                          )}
                          {item.selectedSize && (
                            <span className="px-2 py-0.5 rounded-md bg-[#E9E2D4] dark:bg-amber-500/10 border border-[#D4CCBC] dark:border-amber-500/20">
                              المقاس: {item.selectedSize}
                            </span>
                          )}
                          <span className="font-mono text-[#C2410C] dark:text-amber-300 font-bold">
                            {itemPrice} ج.م للقطعة
                          </span>
                        </div>
                        {item.customNotes && (
                          <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] truncate">
                            ملاحظات خاصة: {item.customNotes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Quantity & Delete */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E]">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(itemId, -1)}
                          className="w-6 h-6 rounded-lg bg-[#E9E2D4] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-center cursor-pointer"
                          title="تقليل الكمية"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono font-black text-[#C2410C] dark:text-amber-300 text-xs">
                          {itemQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(itemId, 1)}
                          className="w-6 h-6 rounded-lg bg-[#E9E2D4] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-center cursor-pointer"
                          title="زيادة الكمية"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(itemId)}
                        className="p-1.5 rounded-lg bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] hover:text-rose-500 transition cursor-pointer"
                        title="حذف القطعة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. Customer Auth Banner / Info */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-l from-[#E9E2D4] to-[#F5DFC6]/70 dark:from-[#132040] dark:to-[#1A2B54] border border-[#D4CCBC] dark:border-[#22355E] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              {customerUser ? (
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
                    ✓
                  </div>
                  <div>
                    <span className="font-bold text-[#0C1427] dark:text-[#F7F3EA] block">
                      مسجل بحساب: {customerUser.name} ({customerUser.phone})
                    </span>
                    {builderConfig.loyalty?.enabled && (
                      <span className="text-[11px] text-[#C2410C] dark:text-amber-300">
                        رصيد نقاط الولاء الحالي: {customerUser.loyaltyPoints} نقطة
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-[#EA580C] dark:text-amber-400 shrink-0" />
                  <div>
                    <span className="font-black text-[#0C1427] dark:text-amber-300 block">
                      هل تملك حساباً في عائلة الشمساوية؟
                    </span>
                    <span className="text-[11px] text-[#334155] dark:text-[#CBD5E1]">
                      {builderConfig.loyalty?.enabled
                        ? 'سجّل الآن لحفظ نقاط الولاء الخاصة بك مع كل طلبية.'
                        : 'سجّل دخولك لملء بيانات الشحن تلقائياً في ثوانٍ.'}
                    </span>
                  </div>
                </div>
              )}

              {!customerUser && (
                <button
                  type="button"
                  onClick={onOpenCustomerAuth}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] text-white font-black text-xs shrink-0 cursor-pointer shadow-sm"
                >
                  تسجيل الدخول / إنشاء حساب 🏷️
                </button>
              )}
            </div>

            {/* 3. Shipping Details Form */}
            <div className="p-4 rounded-2xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3 text-xs">
              <h4 className="font-black text-[#C2410C] dark:text-amber-300 flex items-center gap-2">
                <Truck className="w-4 h-4" />
                <span>بيانات الشحن والتوصيل المنزلي</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                    اسم المستلم *
                  </label>
                  <input
                    type="text"
                    value={customerUser?.name || guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="الاسم الكريم بالكامل"
                    disabled={!!customerUser}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C] disabled:opacity-75"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                    رقم الهاتف الأساسي * (إجباري)
                  </label>
                  <input
                    type="tel"
                    value={customerUser?.phone || guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="010XXXXXXXX"
                    disabled={!!customerUser}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold font-mono outline-none focus:border-[#EA580C] disabled:opacity-75"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                    المحافظة * (لحساب قيمة الشحن الفعلي)
                  </label>
                  <select
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C]"
                  >
                    {governorates.map((gov) => (
                      <option key={gov} value={gov} className="bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA]">
                        {gov} (شحن: {calculateShippingRate(gov)} ج.م)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                    رقم هاتف بديل (اختياري)
                  </label>
                  <input
                    type="tel"
                    value={customerUser?.alternatePhone || guestAltPhone}
                    onChange={(e) => setGuestAltPhone(e.target.value)}
                    placeholder="رقم آخر لضمان سهولة التواصل"
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold font-mono outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                  العنوان التفصيلي للتسليم * (المنطقة، الشارع، رقم العمارة والشقة)
                </label>
                <textarea
                  value={customerUser?.detailedAddress || guestAddress}
                  onChange={(e) => setGuestAddress(e.target.value)}
                  placeholder="اكتب العنوان بدقة ليصل مندوب الشحن لمنزلك دون تأخير"
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C] resize-none"
                  required
                />
              </div>
            </div>

            {/* 4. Payment Method & 33% Advance Contractual Rule */}
            <div className="p-4 rounded-2xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3 text-xs">
              <h4 className="font-black text-[#C2410C] dark:text-amber-300 flex items-center justify-between flex-wrap gap-2">
                <span className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4" />
                  <span>طريقة السداد وجدية حجز تصنيع الهاند ميد (33%)</span>
                </span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F5DFC6] dark:bg-amber-500/20 text-[#9A3412] dark:text-amber-300 border border-[#EA580C]/30 font-bold">
                  دفعة تعاقدية: {advancePaymentAmount} ج.م
                </span>
              </h4>

              <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                نظراً لأن مشغولات الهاند ميد تُصنع يدوياً خصيصاً لحضرتك وبألوان ومقاسات منزلك، يُشترط سداد دفعة جدية لا تقل عن 33% لبدء خط الإنتاج بالورشة، ويُسدد المبلغ المتبقي عند الاستلام والفحص.
              </p>

              {/* Payment Method Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('instapay')}
                  className={`p-3 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                    paymentMethod === 'instapay'
                      ? 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] border-[#C2410C] text-white font-black'
                      : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#CBD5E1]'
                  }`}
                >
                  <span className="text-sm">⚡ إنستاباي InstaPay</span>
                  <span className={`text-[10px] ${paymentMethod === 'instapay' ? 'text-amber-100' : 'text-[#475569] dark:text-[#94A3B8]'}`}>تحويل لحظي مباشر</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('vodafone_cash')}
                  className={`p-3 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                    paymentMethod === 'vodafone_cash'
                      ? 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] border-[#C2410C] text-white font-black'
                      : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#CBD5E1]'
                  }`}
                >
                  <span className="text-sm">📱 محفظة إلكترونية كاش</span>
                  <span className={`text-[10px] ${paymentMethod === 'vodafone_cash' ? 'text-amber-100' : 'text-[#475569] dark:text-[#94A3B8]'}`}>فودافون كاش / محافظ البنوك</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`p-3 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                    paymentMethod === 'cash'
                      ? 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] border-[#C2410C] text-white font-black'
                      : 'bg-[#F7F3EA] dark:bg-[#0D162E] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#CBD5E1]'
                  }`}
                >
                  <span className="text-sm">💵 كاش عند الاستلام</span>
                  <span className={`text-[10px] ${paymentMethod === 'cash' ? 'text-amber-100' : 'text-[#475569] dark:text-[#94A3B8]'}`}>سداد الباقي نقداً مع المندوب</span>
                </button>
              </div>

              {/* Transfer Box: Shows Artisan's own phone when direct visibility is ON, or Platform escrow phone ONLY when client data is hidden */}
              <div className="p-3.5 rounded-xl bg-[#E9E2D4] dark:bg-amber-500/10 border border-[#D4CCBC] dark:border-amber-400/40 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#9A3412] dark:text-amber-300">
                      {useArtisanDirectPayment
                        ? `رقم تحويل العربون لـ ${activePaymentRecipientName}:`
                        : 'رقم الشركة الرسمي للتحويل:'}
                    </span>
                    <span className="font-mono text-base font-black text-[#0C1427] dark:text-[#F7F3EA] bg-[#F7F3EA] dark:bg-[#060B18] px-2.5 py-1 rounded-lg border border-[#D4CCBC] dark:border-amber-500/40" dir="ltr">
                      {activePaymentPhone}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPaymentPhone}
                    className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedNumber ? 'تم النسخ بنجاح ✓' : 'نسخ الرقم'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  مستلم العربون: <strong>{activePaymentRecipientName}</strong> — بعد تسجيل الطلب ستظهر لك خطوة إرسال الإيصال وإدخال <strong>كود تأكيد سداد العربون (6 أرقام)</strong> لخصمه رسمياً من الحساب واعتماد الطلب.
                </p>

                <div>
                  <label className="block text-[#0C1427] dark:text-[#CBD5E1] text-[11px] font-bold mb-1">
                    ملاحظة أو رقم المحفظة المحوَّل منها (اختياري):
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="مثال: تحويل من محفظة 010... أو اسم الحساب"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] text-xs outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>
            </div>

            {/* 5. Cost Summary, Dynamic Coupons, Free Shipping & Shipping Mode Notice */}
            <div className="p-4 rounded-2xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#334155] dark:text-[#CBD5E1]">قيمة المنتجات:</span>
                <span className="font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA]">{subtotal} ج.م</span>
              </div>

              {/* Dynamic Multi-Type Coupon Row */}
              {builderConfig.couponsEnabled !== false && (
                <div className="space-y-1.5 py-2 border-t border-[#D4CCBC] dark:border-[#22355E]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[#334155] dark:text-[#CBD5E1] flex items-center gap-1 font-bold">
                        <Tag className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>كود الخصم:</span>
                      </span>
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="أدخل الكود"
                        className="w-28 px-2 py-1 rounded-md bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-mono font-bold uppercase text-center text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-3 py-1 rounded-md bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-[11px] cursor-pointer"
                      >
                        تطبيق
                      </button>
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-[11px] text-rose-600 dark:text-rose-400 font-bold cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                    {appliedCoupon && (
                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                        {appliedCoupon.type === 'free_shipping'
                          ? `شحن مجاني (${appliedCoupon.code}) ✓`
                          : `- ${discountAmount} ج.م (${appliedCoupon.code})`}
                      </span>
                    )}
                  </div>
                  {couponError && (
                    <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{couponError}</p>
                  )}
                </div>
              )}

              {/* Automatic Workshop Bundle Discount Row */}
              {totalBundleDiscount > 0 && (
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300 font-black py-1 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  <span className="flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 shrink-0" />
                    <span>خصم باقات الورش التلقائي:</span>
                  </span>
                  <span className="font-mono">- {totalBundleDiscount.toLocaleString('ar-EG')} ج.م ✓</span>
                </div>
              )}

              {/* Phase 2: Shopping Wallet Points Redemption (Strictly Separate + Margin Protected) */}
              {loyaltyConfig.enabled && customerUser && shoppingWalletBalance > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-black text-[#0C1427] dark:text-[#F7F3EA]">
                      <input
                        type="checkbox"
                        checked={useShoppingWalletPoints}
                        onChange={(e) => setUseShoppingWalletPoints(e.target.checked)}
                        disabled={shoppingRedemption.discountEgp <= 0}
                        className="w-4 h-4 accent-[#EA580C]"
                      />
                      <Coins className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FBBF24]" />
                      <span>
                        استبدال نقاط «محفظة التسوق» ({shoppingWalletBalance} نقطة ≈{' '}
                        {pointsToEgp(shoppingWalletBalance, loyaltyConfig)} ج.م)
                      </span>
                    </label>
                    {appliedShoppingPointsDiscount > 0 && (
                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                        - {appliedShoppingPointsDiscount} ج.م ({appliedShoppingPointsUsed} نقطة) ✓
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      سقف الاستبدال حتى {loyaltyConfig.customerMaxDiscountPercent}% من الطلب (1 نقطة ={' '}
                      {loyaltyConfig.pointValueEgp} ج.م) — الخصم مموّل بالكامل من المنصة ولا يُخصم من صافي ربح الفنان.
                    </span>
                  </p>
                </div>
              )}

              {/* Free Shipping Threshold Progress Hint */}
              {builderConfig.freeShippingThresholdEnabled &&
                builderConfig.freeShippingThresholdAmount > 0 &&
                !isThresholdFreeShipping &&
                !isCouponFreeShipping &&
                !isProductFreeShipping && (
                  <div className="p-2 rounded-lg bg-[#E9E2D4] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-bold text-[#9A3412] dark:text-[#FBBF24]">
                    🚚 أضف منتجات بقيمة{' '}
                    {(builderConfig.freeShippingThresholdAmount - subtotal).toLocaleString('ar-EG')} ج.م للحصول على شحن مجاني!
                  </div>
                )}

              <div className="flex items-center justify-between">
                <span className="text-[#334155] dark:text-[#CBD5E1]">تكلفة الشحن والتوصيل ({governorate}):</span>
                {shippingCost === 0 &&
                (isThresholdFreeShipping || isCouponFreeShipping || isProductFreeShipping) ? (
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                    شحن مجاني بالكامل ✓
                  </span>
                ) : (
                  <span className="font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA]">{shippingCost} ج.م</span>
                )}
              </div>

              <div className="pt-2 border-t border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-between text-sm sm:text-base font-black">
                <span className="text-[#C2410C] dark:text-amber-300">إجمالي الفاتورة:</span>
                <div className="text-left">
                  <span className="font-mono text-[#EA580C] dark:text-amber-300 text-lg block">
                    {finalTotal} ج.م
                  </span>
                  {customerCurrency !== 'EGP' && (
                    <span className="text-[10px] font-mono font-bold text-[#475569] dark:text-[#94A3B8] block">
                      ≈ {fromEgpAmount(finalTotal, customerCurrency).toLocaleString('ar-EG')}{' '}
                      {getCurrencyInfo(customerCurrency).symbol}
                    </span>
                  )}
                </div>
              </div>

              {builderConfig.loyalty?.enabled && estimatedLoyaltyPoints > 0 && (
                <div className="flex items-center justify-between text-[11px] font-bold text-[#9A3412] dark:text-[#FBBF24]">
                  <span className="flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5" />
                    <span>نقاط الولاء المكتسبة من هذا الطلب:</span>
                  </span>
                  <span className="font-mono font-black">+{estimatedLoyaltyPoints} نقطة</span>
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-amber-500/10 border border-[#D4CCBC] dark:border-amber-500/30 flex items-center justify-between flex-wrap gap-2 text-xs font-bold">
                <div className="text-[#9A3412] dark:text-amber-300">
                  <span>الدفعة التعاقدية للبدء (33%): </span>
                  <span className="font-mono font-black text-[#0C1427] dark:text-[#F7F3EA]">{advancePaymentAmount} ج.م</span>
                  {customerCurrency !== 'EGP' && (
                    <span className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8] mr-1">
                      (≈ {fromEgpAmount(advancePaymentAmount, customerCurrency).toLocaleString('ar-EG')}{' '}
                      {getCurrencyInfo(customerCurrency).symbol})
                    </span>
                  )}
                </div>
                <div className="text-emerald-800 dark:text-emerald-300">
                  <span>الباقي عند التسليم: </span>
                  <span className="font-mono font-black text-[#0C1427] dark:text-[#F7F3EA]">{remainingAtDelivery} ج.م</span>
                  {customerCurrency !== 'EGP' && (
                    <span className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8] mr-1">
                      (≈ {fromEgpAmount(remainingAtDelivery, customerCurrency).toLocaleString('ar-EG')}{' '}
                      {getCurrencyInfo(customerCurrency).symbol})
                    </span>
                  )}
                </div>
              </div>

              {deliveryEstimate && (
                <div className="p-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] flex items-center gap-2 text-[11px] font-bold text-[#0C1427] dark:text-[#F7F3EA]">
                  <Calendar className="w-4 h-4 shrink-0 text-[#EA580C] dark:text-[#FBBF24]" />
                  <span>{deliveryEstimate.labelAr}</span>
                </div>
              )}

              {/* Editable Platform vs Direct Workshop Shipping Fulfillment Notice */}
              {activeShippingNotice && (
                <div
                  className={`p-3 rounded-xl border flex items-start gap-2.5 text-[11px] font-bold leading-relaxed ${
                    isOrderClientHidden
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-[#FFEDD5] dark:bg-[#1E130A] border-[#EA580C]/40 text-[#9A3412] dark:text-[#FDBA74]'
                  }`}
                >
                  {isOrderClientHidden ? (
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Truck className="w-4 h-4 shrink-0 mt-0.5 text-[#EA580C] dark:text-[#FBBF24]" />
                  )}
                  <span>{activeShippingNotice}</span>
                </div>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs font-bold text-center">
                {formError}
              </div>
            )}

            {/* Submit Action Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] hover:from-[#9A3412] hover:to-[#EA580C] text-white font-black text-sm shadow-xl transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {isSubmitting
                    ? 'جاري إرسال طلبك للمتجر...'
                    : `إرسال الطلب الآن وتأكيد العربون (${advancePaymentAmount} ج.م) ✨`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
