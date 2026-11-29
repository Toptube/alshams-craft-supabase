import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Package,
  Search,
  CheckCircle2,
  Clock,
  Truck,
  Store,
  Copy,
  Check,
  ArrowRight,
  LogIn,
  ShieldCheck,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { AlShamsFalconEmblem } from '../brand/BrandAssets';
import { buildClientPortalUrl } from '../../lib/appRoutes';

interface ClientPortalInfo {
  slug: string;
  displayName: string;
  workshop?: {
    id: string;
    brandName: string;
    storeSlug?: string | null;
    logoUrl?: string | null;
  } | null;
  ordersCount?: number;
}

interface TrackedOrder {
  id: string;
  trackingCode: string;
  status: string;
  totalAmount: number;
  currencySymbol: string;
  createdAt: string;
  workshopName?: string;
  itemsCount?: number;
  itemsPreview?: string[];
}

interface ClientPublicPortalViewProps {
  slug?: string;
  onOpenStore: (storeSlug: string) => void;
  onOpenMarket: () => void;
  onOpenLogin: (role?: 'artisan' | 'supplier') => void;
  onGoHome: () => void;
}

const ORDER_STATUS_META: Record<string, { label: string; color: string; step: number }> = {
  pending: { label: 'قيد المراجعة والتأكيد', color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800', step: 1 },
  confirmed: { label: 'تم تأكيد الطلب', color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800', step: 2 },
  in_production: { label: 'جاري التجهيز والتصنيع', color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800', step: 2 },
  shipped: { label: 'في الطريق للشحن', color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800', step: 3 },
  delivered: { label: 'تم التسليم بنجاح', color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800', step: 4 },
  completed: { label: 'مكتمل', color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800', step: 4 },
  cancelled: { label: 'ملغي', color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800', step: 0 },
};

export const ClientPublicPortalView: React.FC<ClientPublicPortalViewProps> = ({
  slug,
  onOpenStore,
  onOpenMarket,
  onOpenLogin,
  onGoHome,
}) => {
  const [portal, setPortal] = useState<ClientPortalInfo | null>(null);
  const [loadingPortal, setLoadingPortal] = useState(Boolean(slug));
  const [portalNotFound, setPortalNotFound] = useState(false);

  const [phoneOrCode, setPhoneOrCode] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = portal?.displayName
        ? `بوابة العميل ${portal.displayName} | منظومة الشمساوية`
        : 'بوابة العملاء وتتبع الطلبات | منظومة الشمساوية';
    }
  }, [portal?.displayName]);

  useEffect(() => {
    if (!slug) {
      setLoadingPortal(false);
      setPortal(null);
      setPortalNotFound(false);
      return;
    }
    let cancelled = false;
    setLoadingPortal(true);
    setPortalNotFound(false);

    fetch(`/api/public/client/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) setPortalNotFound(true);
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.client) {
          setPortal(data.client);
        } else if (!cancelled) {
          setPortalNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) setPortalNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingPortal(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleTrackOrders = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = phoneOrCode.trim();
    if (q.length < 4) {
      setTrackingError('من فضلك أدخل رقم الموبايل أو كود تتبع الطلب (4 أحرف على الأقل)');
      return;
    }
    setTrackingError('');
    setTrackingLoading(true);
    setHasSearched(true);
    try {
      const res = await fetch('/api/public/client/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          clientSlug: slug || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTrackingError(data?.error || 'تعذر البحث عن الطلبات حالياً');
        setOrders([]);
      } else {
        setOrders(Array.isArray(data?.orders) ? data.orders : []);
      }
    } catch {
      setTrackingError('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى');
      setOrders([]);
    } finally {
      setTrackingLoading(false);
    }
  };

  const personalUrl = slug ? buildClientPortalUrl(slug) : '';

  const handleCopyPersonalLink = async () => {
    if (!personalUrl) return;
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {}
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#F2ECE1] dark:bg-[#060B18] text-[#0C1427] dark:text-[#F7F3EA] font-sans flex flex-col"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D4CCBC]/70 dark:border-[#1E2E52] bg-white/85 dark:bg-[#0B1328]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 cursor-pointer text-right"
          >
            <AlShamsFalconEmblem size="sm" />
            <div>
              <div className="text-sm sm:text-base font-black text-[#0C1427] dark:text-amber-300 leading-tight">
                منظومة الشمساوية
              </div>
              <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                بوابة العملاء وتتبع الطلبات
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMarket}
              className="px-3 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>تصفح السوق</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLogin('artisan')}
              className="px-3 py-1.5 rounded-xl border border-[#D4CCBC] dark:border-[#2A4073] bg-white dark:bg-[#132040] hover:bg-stone-50 dark:hover:bg-[#1B2D59] text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">دخول الفنانين والموردين</span>
              <span className="sm:hidden">دخول</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 sm:py-12 space-y-6">
        {/* Welcome / Client Identity Banner */}
        <section className="rounded-3xl border border-[#D4CCBC] dark:border-[#1E2E52] bg-white dark:bg-[#0D1730] p-6 sm:p-8 shadow-sm">
          {loadingPortal ? (
            <div className="flex items-center justify-center gap-3 py-6">
              <div className="w-6 h-6 border-2 border-[#EA580C] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8]">
                جاري تحميل صفحتك الخاصة...
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#EA580C] dark:text-amber-400">
                    <Sparkles className="w-4 h-4" />
                    <span>{portal ? 'رابط العميل الفرعي الخاص' : 'بوابة متابعة طلبات العملاء'}</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-[#0C1427] dark:text-white">
                    {portal ? `أهلاً بك يا ${portal.displayName}` : 'أهلاً بك في بوابة عملاء الشمساوية'}
                  </h1>
                  <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                    {portal
                      ? 'هذه صفحتك الخاصة على منظومة الشمساوية لمتابعة طلباتك والتواصل المباشر مع الورشة وتصفح أحدث المنتجات اليدوية.'
                      : 'تابع حالة طلباتك من ورش وفنانين الشمساوية لحظة بلحظة باستخدام رقم موبايلك أو كود الطلب.'}
                  </p>
                </div>

                {personalUrl && portal && (
                  <button
                    type="button"
                    onClick={handleCopyPersonalLink}
                    className="shrink-0 px-4 py-2.5 rounded-2xl border border-[#D4CCBC] dark:border-[#2A4073] bg-[#F7F3EA] dark:bg-[#132040] hover:bg-stone-100 dark:hover:bg-[#1B2D59] text-xs font-black flex items-center gap-2 transition cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-400">تم نسخ رابطك الخاص</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#EA580C]" />
                        <span>نسخ رابطك الشخصي</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {portalNotFound && slug && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    لم نجد ملف عميل مسجل بهذا الرابط، لكن يمكنك متابعة أي طلب لك مباشرة عبر نموذج البحث بالأسفل.
                  </span>
                </div>
              )}

              {portal?.workshop && (
                <div className="pt-4 border-t border-[#E5DEC9] dark:border-[#1E2E52] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#F7F3EA] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#2A4073] flex items-center justify-center overflow-hidden">
                      {portal.workshop.logoUrl ? (
                        <img
                          src={portal.workshop.logoUrl}
                          alt={portal.workshop.brandName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Store className="w-5 h-5 text-[#EA580C]" />
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        ورشتك المفضلة
                      </div>
                      <div className="text-sm font-black text-[#0C1427] dark:text-white">
                        {portal.workshop.brandName}
                      </div>
                    </div>
                  </div>

                  {portal.workshop.storeSlug && (
                    <button
                      type="button"
                      onClick={() => onOpenStore(portal.workshop!.storeSlug!)}
                      className="px-4 py-2 rounded-xl bg-[#0C1427] dark:bg-amber-500 text-white dark:text-[#0C1427] text-xs font-black flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer"
                    >
                      <Store className="w-4 h-4" />
                      <span>زيارة متجر الورشة</span>
                      <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Order Tracking Card */}
        <section className="rounded-3xl border border-[#D4CCBC] dark:border-[#1E2E52] bg-white dark:bg-[#0D1730] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-[#0C1427] dark:text-white flex items-center gap-2">
                <Package className="w-5 h-5 text-[#EA580C]" />
                <span>تتبع طلباتك لحظة بلحظة</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                أدخل رقم الموبايل المسجل في الطلب أو كود التتبع لعرض حالة الطلبات الخاصة بك بأمان.
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0 hidden sm:block" />
          </div>

          <form onSubmit={handleTrackOrders} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={phoneOrCode}
                onChange={(e) => setPhoneOrCode(e.target.value)}
                placeholder="مثال: 01012345678 أو كود الطلب ORD-..."
                className="w-full pr-10 pl-4 py-3 rounded-2xl border border-[#D4CCBC] dark:border-[#2A4073] bg-[#F7F3EA]/60 dark:bg-[#132040] text-sm font-bold text-[#0C1427] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              />
            </div>
            <button
              type="submit"
              disabled={trackingLoading}
              className="px-6 py-3 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {trackingLoading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Truck className="w-4 h-4" />
              )}
              <span>عرض طلباتي</span>
            </button>
          </form>

          {trackingError && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{trackingError}</span>
            </div>
          )}

          {hasSearched && !trackingLoading && !trackingError && orders.length === 0 && (
            <div className="p-6 rounded-2xl border border-dashed border-[#D4CCBC] dark:border-[#2A4073] text-center space-y-2">
              <Clock className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <p className="text-sm font-black text-[#0C1427] dark:text-white">
                لا توجد طلبات مطابقة لهذا الرقم أو الكود حالياً
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                تأكد من كتابة رقم الهاتف بنفس الصيغة المستخدمة عند إتمام الطلب، أو تصفح سوق الشمساوية لعمل طلب جديد.
              </p>
            </div>
          )}

          {orders.length > 0 && (
            <div className="space-y-3">
              {orders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
                return (
                  <div
                    key={order.id}
                    className="p-4 rounded-2xl border border-[#E5DEC9] dark:border-[#1E2E52] bg-[#FAF7F0] dark:bg-[#101B36] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-[#0C1427] text-white dark:bg-amber-500/20 dark:text-amber-300">
                          {order.trackingCode}
                        </span>
                        {order.workshopName && (
                          <span className="text-xs font-extrabold text-[#475569] dark:text-[#CBD5E1]">
                            {order.workshopName}
                          </span>
                        )}
                      </div>
                      <span className={`text-xs font-black px-3 py-1 rounded-xl border ${meta.color}`}>
                        {meta.label}
                      </span>
                    </div>

                    {order.itemsPreview && order.itemsPreview.length > 0 && (
                      <div className="text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                        المنتجات: {order.itemsPreview.join(' • ')}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5DEC9] dark:border-[#1E2E52] text-xs">
                      <span className="font-bold text-[#64748B] dark:text-[#94A3B8]">
                        تاريخ الطلب:{' '}
                        {new Date(order.createdAt).toLocaleDateString('ar-EG', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span className="font-black text-[#0C1427] dark:text-amber-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          الإجمالي: {Number(order.totalAmount || 0).toLocaleString('ar-EG')} {order.currencySymbol || 'ج.م'}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Role Entry Switcher */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onOpenLogin('artisan')}
            className="p-4 rounded-2xl border border-[#D4CCBC] dark:border-[#1E2E52] bg-white dark:bg-[#0D1730] hover:border-[#EA580C] text-right transition cursor-pointer"
          >
            <div className="text-sm font-black text-[#0C1427] dark:text-white">هل أنت فنان أو صاحب ورشة؟</div>
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              سجّل دخولك لورشتك السحابية وإدارة متجرك وكتالوجك الخاص
            </div>
          </button>
          <button
            type="button"
            onClick={() => onOpenLogin('supplier')}
            className="p-4 rounded-2xl border border-[#D4CCBC] dark:border-[#1E2E52] bg-white dark:bg-[#0D1730] hover:border-[#EA580C] text-right transition cursor-pointer"
          >
            <div className="text-sm font-black text-[#0C1427] dark:text-white">هل أنت مورد خامات ومستلزمات؟</div>
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              ادخل إلى بوابة الموردين لإدارة التوريد وفروعك وعملائك
            </div>
          </button>
        </section>
      </main>
    </div>
  );
};
