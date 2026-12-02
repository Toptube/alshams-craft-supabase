import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  CloudUpload,
  Layers,
  Image as ImageIcon,
  Settings,
  Database,
  Bell,
  BellRing,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { authedFetch } from '../../lib/apiClient';
import { syncUnifiedMaterialsToSupabaseApi } from '../../db/unifiedMaterialsService';
import { syncPlatformSettingsFromCloud } from '../../services/marketplaceCartService';
import { flushProductSync } from '../../db/productsCloud';
import {
  subscribeToWebPush,
  sendServerTestPush,
  dispatchArtisanNotification,
} from '../../lib/pushNotifications';
import { playSuccessSound, unlockAudioEngine } from '../../lib/sounds';

function readBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

interface AdminSyncCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  workshopId: string;
  userEmail?: string;
  isSuperAdmin: boolean;
  onOpenDetailedWorkshopBackup?: () => void;
}

type TaskKey = 'images' | 'materials' | 'settings' | 'workshop';
type TaskStatus = 'idle' | 'running' | 'success' | 'error';

interface TaskState {
  status: TaskStatus;
  message: string;
}

const INITIAL_TASKS: Record<TaskKey, TaskState> = {
  images: { status: 'idle', message: '' },
  materials: { status: 'idle', message: '' },
  settings: { status: 'idle', message: '' },
  workshop: { status: 'idle', message: '' },
};

export const AdminSyncCenterModal: React.FC<AdminSyncCenterModalProps> = ({
  isOpen,
  onClose,
  workshopId,
  userEmail,
  isSuperAdmin,
  onOpenDetailedWorkshopBackup,
}) => {
  const [tasks, setTasks] = useState<Record<TaskKey, TaskState>>(INITIAL_TASKS);
  const [syncingAll, setSyncingAll] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [pushState, setPushState] = useState<{ type: 'idle' | 'success' | 'warn' | 'error'; text: string }>({
    type: 'idle',
    text: '',
  });
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    readBrowserNotificationPermission()
  );

  useEffect(() => {
    if (isOpen) {
      setNotifPerm(readBrowserNotificationPermission());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const updateTask = (key: TaskKey, status: TaskStatus, message: string) => {
    setTasks((prev) => ({ ...prev, [key]: { status, message } }));
  };

  // 1. ترحيل ومزامنة الصور إلى alshams-media
  const runImagesSync = async (): Promise<boolean> => {
    updateTask('images', 'running', 'جاري فحص وترحيل الصور إلى التخزين السحابي alshams-media...');
    let totalMoved = 0;
    try {
      for (let round = 0; round < 30; round++) {
        const res = await authedFetch('/api/admin/storage/migrate-existing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batchSize: 12 }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          updateTask(
            'images',
            'error',
            data?.error || 'تعذر تشغيل ترحيل الصور — تأكد من رفع آخر تحديث على Cloudflare Workers.'
          );
          return false;
        }
        const movedNow = Number(data.migratedCount || 0);
        totalMoved += movedNow;
        const remaining = Number(data.remainingEstimate || 0);
        if (movedNow === 0 || remaining === 0) {
          updateTask(
            'images',
            'success',
            totalMoved > 0
              ? `تم ترحيل ${totalMoved} صورة بنجاح إلى alshams-media.`
              : 'جميع الصور محفوظة بالفعل على alshams-media ومحدّثة بالكامل.'
          );
          return true;
        }
        updateTask(
          'images',
          'running',
          `تم ترحيل ${totalMoved} صورة حتى الآن... جاري استكمال الباقي (${remaining} متبقي).`
        );
      }
      updateTask('images', 'success', `تم ترحيل ${totalMoved} صورة — يمكنك الضغط مجدداً لاستكمال أي دفعات متبقية.`);
      return true;
    } catch {
      updateTask('images', 'error', 'تعذر الاتصال أثناء مزامنة الصور.');
      return false;
    }
  };

  // 2. مزامنة منظومة الخامات الموحدة مع Supabase
  const runUnifiedMaterialsSync = async (): Promise<boolean> => {
    updateTask('materials', 'running', 'جاري مزامنة جميع جداول الخامات الموحدة مع Supabase...');
    try {
      const res = await syncUnifiedMaterialsToSupabaseApi();
      if (res.success) {
        const vc = res.verifiedCounts;
        updateTask(
          'materials',
          'success',
          vc
            ? `تمت المزامنة بنجاح (${vc.masters} صنف أم · ${vc.brands} ماركة · ${vc.specs} مواصفة).`
            : 'تمت مزامنة منظومة الخامات الموحدة مع Supabase بنجاح.'
        );
        return true;
      }
      updateTask('materials', 'error', res.error || 'تعذر مزامنة الخامات الموحدة مع Supabase.');
      return false;
    } catch {
      updateTask('materials', 'error', 'تعذر الاتصال بخادم الخامات الموحدة.');
      return false;
    }
  };

  // 3. مزامنة إعدادات المنصة والسمات والسوق
  const runPlatformSettingsSync = async (): Promise<boolean> => {
    updateTask('settings', 'running', 'جاري تحديث إعدادات المنصة والسمات والشعارات من السحابة...');
    try {
      await syncPlatformSettingsFromCloud();
      updateTask('settings', 'success', 'تمت مزامنة إعدادات المنصة والسمات والشعارات بنجاح.');
      return true;
    } catch {
      updateTask('settings', 'error', 'تعذر تحديث إعدادات المنصة حالياً.');
      return false;
    }
  };

  // 4. مزامنة بيانات الورشة المحلية (المنتجات والكتالوج)
  const runWorkshopDataSync = async (): Promise<boolean> => {
    updateTask('workshop', 'running', 'جاري مزامنة منتجات وبيانات الورشة المحلية مع السحابة...');
    try {
      await flushProductSync(workshopId);
      updateTask('workshop', 'success', 'تمت مزامنة بيانات ومنتجات الورشة المحلية بنجاح.');
      return true;
    } catch {
      updateTask('workshop', 'error', 'تعذر مزامنة بيانات الورشة حالياً.');
      return false;
    }
  };

  // زر واحد: مزامنة الكل الآن
  const handleSyncAll = async () => {
    if (syncingAll) return;
    setSyncingAll(true);
    try {
      let okCount = 0;
      if (isSuperAdmin) {
        if (await runImagesSync()) okCount++;
        if (await runUnifiedMaterialsSync()) okCount++;
      }
      if (await runPlatformSettingsSync()) okCount++;
      if (await runWorkshopDataSync()) okCount++;
      if (okCount > 0) {
        playSuccessSound();
      }
    } finally {
      setSyncingAll(false);
    }
  };

  // تفعيل وتجربة إشعارات المتصفح والأوردرات الفورية (طلب الإذن مباشرة عند الضغط قبل أي await!)
  const handleEnableAndTestPush = async () => {
    if (testingPush) return;

    // 1. تشغيل محرك الصوت فوراً داخل نفس لمسة المستخدم
    unlockAudioEngine();

    // 2. فحص آيفون بدون تثبيت PWA
    const isIos =
      typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent || '');
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

    if (isIos && !isStandalone) {
      setPushState({
        type: 'warn',
        text: 'على الآيفون: افتح المنظومة من سفاري ثم اضغط مشاركة ⇠ «إضافة إلى الشاشة الرئيسية»، وافتحها من الأيقونة حتى يظهر لك طلب السماح بالإشعارات.',
      });
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushState({
        type: 'error',
        text: 'هذا المتصفح لا يدعم إشعارات الويب. يُنصح باستخدام متصفح Chrome أو تثبيت التطبيق.',
      });
      return;
    }

    // 3. إذا كان الإذن لم يُطلب بعد (default)، نستدعي Notification.requestPermission() فوراً وبشكل متزامن
    //    قبل أي await حتى يظهر مربع "السماح بالإشعارات / Allow" الأصلي للمتصفح تلقائياً!
    const currentPerm = Notification.permission;
    let permissionPromise: Promise<NotificationPermission> | null = null;
    if (currentPerm === 'default') {
      try {
        permissionPromise = Notification.requestPermission();
      } catch {
        permissionPromise = null;
      }
    }

    if (currentPerm === 'denied') {
      setNotifPerm('denied');
      setPushState({
        type: 'warn',
        text: 'المتصفح سبق ورفض الإشعارات لهذا الرابط (وبحماية المتصفح لا يمكن إظهار رسالة السماح تلقائياً مرة ثانية). لتفعيلها في ثانيتين: اضغط على أيقونة الإعدادات بجانب اسم الموقع بالأعلى ⇠ الأذونات ⇠ الإشعارات ⇠ سماح، ثم اضغط هنا مجدداً.',
      });
      return;
    }

    setTestingPush(true);
    setPushState({ type: 'idle', text: '' });

    try {
      let finalPerm: NotificationPermission = currentPerm;
      if (permissionPromise) {
        finalPerm = await permissionPromise;
      }
      setNotifPerm(finalPerm);

      if (finalPerm !== 'granted') {
        setPushState({
          type: 'warn',
          text:
            finalPerm === 'denied'
              ? 'تم اختيار عدم السماح. يمكنك تفعيل الإشعارات لاحقاً من أيقونة الإعدادات بجانب رابط الموقع بالأعلى.'
              : 'لم يتم تأكيد السماح بالإشعارات — اضغط «سماح / Allow» عند ظهور رسالة المتصفح.',
        });
        return;
      }

      // 4. ربط اشتراك Web Push بالسحابة ثم إرسال إشعار أوردر تجريبي فعلي
      await subscribeToWebPush({
        workshopId,
        email: userEmail,
        isSuperAdmin,
      });

      const serverSent = await sendServerTestPush({
        workshopId,
        email: userEmail,
        isSuperAdmin,
      });

      if (serverSent) {
        playSuccessSound();
        setPushState({
          type: 'success',
          text: 'تم تفعيل الإشعارات وإرسال إشعار أوردر تجريبي فعلي لجهازك الآن ✅',
        });
      } else {
        // Fallback محلي فوري لتأكيد عمل الإشعار والصوت على هذا الجهاز
        await dispatchArtisanNotification('🛍️ تجربة تنبيه أوردر — منظومة الشمساوية', {
          body: 'الإشعارات مفعّلة بنجاح على هذا الجهاز! سيصلك تنبيه فوري بالصوت والاهتزاز مع كل أوردر جديد.',
          kind: 'order',
          tag: `sync-center-test-${Date.now()}`,
        });
        setPushState({
          type: 'success',
          text: 'تم تفعيل الإشعارات وإرسال تنبيه تجريبي مباشر لجهازك الآن ✅ (تأكد من تثبيت التطبيق على الموبايل لوصول الإشعارات والشاشة مغلقة).',
        });
      }
    } catch {
      setPushState({
        type: 'error',
        text: 'حدث خطأ أثناء تفعيل الإشعارات — حاول مرة أخرى.',
      });
    } finally {
      setTestingPush(false);
    }
  };

  const renderStatusBadge = (status: TaskStatus) => {
    if (status === 'running') {
      return <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin shrink-0" />;
    }
    if (status === 'success') {
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    }
    if (status === 'error') {
      return <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />;
    }
    return null;
  };

  const syncItems: Array<{
    key: TaskKey;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    onRun: () => void;
    adminOnly?: boolean;
  }> = [
    {
      key: 'images',
      title: 'مزامنة وترحيل الصور',
      subtitle: 'نقل صور المنتجات والشعارات إلى التخزين السحابي alshams-media',
      icon: <ImageIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />,
      onRun: () => {
        runImagesSync().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
      adminOnly: true,
    },
    {
      key: 'materials',
      title: 'مزامنة منظومة الخامات الموحدة',
      subtitle: 'تحديث جداول الخامات والماركات والمواصفات مع قاعدة بيانات Supabase',
      icon: <Layers className="w-4 h-4 text-amber-700 dark:text-amber-400" />,
      onRun: () => {
        runUnifiedMaterialsSync().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
      adminOnly: true,
    },
    {
      key: 'settings',
      title: 'مزامنة إعدادات المنصة والسمات',
      subtitle: 'تحديث الشعارات وصفحة الهبوط وإعدادات السوق من السحابة',
      icon: <Settings className="w-4 h-4 text-sky-700 dark:text-sky-400" />,
      onRun: () => {
        runPlatformSettingsSync().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
    },
    {
      key: 'workshop',
      title: 'مزامنة بيانات الورشة المحلية',
      subtitle: 'رفع وحفظ المنتجات والكتالوجات المخزنة على هذا الجهاز للسحابة',
      icon: <Database className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />,
      onRun: () => {
        runWorkshopDataSync().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
    },
  ];

  const visibleItems = syncItems.filter((item) => !item.adminOnly || isSuperAdmin);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !syncingAll) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#0C1427] text-[#F7F3EA] border-b border-[#22355E]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C]/20 border border-[#EA580C]/50 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-4.5 h-4.5 text-[#FBBF24] ${syncingAll ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">مركز المزامنة والإشعارات</h2>
              <p className="text-[11px] text-[#CBD5E1] truncate">
                تحكم واحد في كل المزامنات وإشعارات الأوردرات الفورية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={syncingAll}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* زر رئيسي واحد لمزامنة الكل */}
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncingAll}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-l from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 disabled:opacity-65 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer transition active:scale-[0.99]"
          >
            {syncingAll ? (
              <Loader2 className="w-4.5 h-4.5 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-4.5 h-4.5 text-amber-300 shrink-0" />
            )}
            <span>{syncingAll ? 'جاري مزامنة كل الأنظمة...' : 'مزامنة الكل الآن'}</span>
          </button>

          {/* قائمة المزامنات المنفردة */}
          <div className="space-y-2.5">
            {visibleItems.map((item) => {
              const st = tasks[item.key];
              const isBusy = st.status === 'running' || syncingAll;
              return (
                <div
                  key={item.key}
                  className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#F2ECE1] dark:bg-[#132040] flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                            {item.title}
                          </span>
                          {renderStatusBadge(st.status)}
                        </div>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-snug">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={item.onRun}
                      disabled={isBusy}
                      className="px-3 py-1.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:bg-[#EA580C] hover:text-white text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-black shrink-0 cursor-pointer transition disabled:opacity-55 whitespace-nowrap"
                    >
                      {st.status === 'running' ? 'جاري...' : 'مزامنة'}
                    </button>
                  </div>

                  {st.message && (
                    <p
                      className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border ${
                        st.status === 'error'
                          ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-rose-300/60 dark:border-rose-800/60'
                          : st.status === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-800/60'
                          : 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-300/60 dark:border-amber-800/60'
                      }`}
                    >
                      {st.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {onOpenDetailedWorkshopBackup && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDetailedWorkshopBackup();
              }}
              className="w-full py-2 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <CloudUpload className="w-3.5 h-3.5 text-[#1D3566] dark:text-[#FBBF24]" />
              <span>فتح أداة النسخ الاحتياطي الكامل لبيانات الورشة</span>
            </button>
          )}

          {/* قسم إشعارات الأوردرات الفورية */}
          <div className="rounded-2xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#EA580C]/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  إشعارات الأوردرات الفورية للموبايل
                </span>
              </div>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-lg shrink-0 ${
                  notifPerm === 'granted'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : notifPerm === 'denied'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {notifPerm === 'granted'
                  ? 'مفعّلة'
                  : notifPerm === 'denied'
                  ? 'مغلقة بالمتصفح'
                  : notifPerm === 'default'
                  ? 'تحتاج سماح'
                  : 'غير مدعومة'}
              </span>
            </div>

            <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              عند الضغط سيطلب المتصفح منك السماح بالإشعارات تلقائياً (اضغط «سماح») ثم يرسل لك إشعار أوردر تجريبي فوري بالصوت والاهتزاز.
            </p>

            <button
              type="button"
              onClick={handleEnableAndTestPush}
              disabled={testingPush}
              className="w-full py-2.5 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
            >
              {testingPush ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Bell className="w-4 h-4 shrink-0" />
              )}
              <span>
                {testingPush
                  ? 'جاري التفعيل والإرسال...'
                  : notifPerm === 'granted'
                  ? 'إرسال إشعار أوردر تجريبي الآن'
                  : 'تفعيل الإشعارات وإرسال تجربة فورية'}
              </span>
            </button>

            {pushState.text && (
              <p
                className={`text-[11px] font-bold p-2.5 rounded-xl border leading-relaxed ${
                  pushState.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-800/60'
                    : pushState.type === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300/60 dark:border-rose-800/60'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300/60 dark:border-amber-800/60'
                }`}
              >
                {pushState.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
