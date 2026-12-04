import React, { useState, useEffect, useCallback } from 'react';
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
  Shield,
  Send,
  Minimize2,
  Save,
  Percent,
  Phone,
} from 'lucide-react';
import { authedFetch } from '../../lib/apiClient';
import { supabase } from '../../lib/supabase';
import { syncUnifiedMaterialsToSupabaseApi } from '../../db/unifiedMaterialsService';
import {
  syncPlatformSettingsFromCloud,
  setClientPrivacyActive,
} from '../../services/marketplaceCartService';
import {
  fetchPlatformSettingsCloud,
  savePlatformSettingsCloud,
} from '../../db/marketplaceCloud';
import { flushProductSync } from '../../db/productsCloud';
import {
  subscribeToWebPush,
  sendServerTestPush,
  dispatchArtisanNotification,
} from '../../lib/pushNotifications';
import { playSuccessSound, unlockAudioEngine } from '../../lib/sounds';
import { compressImageDataUrl } from '../../utils/imageCompressor';
import { WhatsAppFreeAlertConfigCard } from '../common/WhatsAppFreeAlertConfigCard';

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

type HubTab = 'sync' | 'alerts' | 'privacy';
type TaskKey = 'compress' | 'images' | 'materials' | 'settings' | 'workshop';
type TaskStatus = 'idle' | 'running' | 'success' | 'error';

interface TaskState {
  status: TaskStatus;
  message: string;
}

const INITIAL_TASKS: Record<TaskKey, TaskState> = {
  compress: { status: 'idle', message: '' },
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
  const [activeTab, setActiveTab] = useState<HubTab>('sync');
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

  // Cloud Platform Settings state (for Super Admin unified settings inside the Gear Hub)
  const [cloudSettingsRaw, setCloudSettingsRaw] = useState<Record<string, any> | null>(null);
  const [loadingCloudSettings, setLoadingCloudSettings] = useState(false);
  const [savingCloudSettings, setSavingCloudSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'idle' | 'success' | 'error'; text: string }>({
    type: 'idle',
    text: '',
  });

  // Editable Super Admin controls
  const [adminTgBotToken, setAdminTgBotToken] = useState('');
  const [adminTgChatId, setAdminTgChatId] = useState('');
  const [adminSupportPhone, setAdminSupportPhone] = useState('201000996059');
  const [hideClientFromArtisans, setHideClientFromArtisans] = useState(false);
  const [clientVisibilityMode, setClientVisibilityMode] = useState<'hidden_all' | 'visible_all' | 'custom_per_workshop'>('visible_all');
  const [depositPercent, setDepositPercent] = useState<number>(33);

  const loadAdminCloudSettings = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoadingCloudSettings(true);
    try {
      const remote = await fetchPlatformSettingsCloud(userEmail);
      const base = remote && typeof remote === 'object' ? remote : {};
      setCloudSettingsRaw(base);
      const wsSupp = base?.marketBuilder?.whatsappSupport || {};
      setAdminTgBotToken(String(wsSupp.telegramBotToken || '').trim());
      setAdminTgChatId(String(wsSupp.telegramChatId || '').trim());
      setAdminSupportPhone(String(wsSupp.phone || '201000996059').trim());

      const privacyBool = Boolean(base.centralShippingPrivacy);
      setHideClientFromArtisans(privacyBool);
      const visMode =
        base.clientVisibilityMode === 'hidden_all' ||
        base.clientVisibilityMode === 'visible_all' ||
        base.clientVisibilityMode === 'custom_per_workshop'
          ? base.clientVisibilityMode
          : privacyBool
          ? 'hidden_all'
          : 'visible_all';
      setClientVisibilityMode(visMode);

      const rawRatio = Number(base.advancePaymentRatio);
      const pct = Number.isFinite(rawRatio) && rawRatio >= 0 && rawRatio <= 1 ? Math.round(rawRatio * 100) : 33;
      setDepositPercent(pct);
    } catch {
      // Keep local defaults if offline
    } finally {
      setLoadingCloudSettings(false);
    }
  }, [isSuperAdmin, userEmail]);

  useEffect(() => {
    if (isOpen) {
      setNotifPerm(readBrowserNotificationPermission());
      setSettingsFeedback({ type: 'idle', text: '' });
      if (isSuperAdmin) {
        void loadAdminCloudSettings();
      }
    }
  }, [isOpen, isSuperAdmin, loadAdminCloudSettings]);

  if (!isOpen) return null;

  const updateTask = (key: TaskKey, status: TaskStatus, message: string) => {
    setTasks((prev) => ({ ...prev, [key]: { status, message } }));
  };

  // Persist Super Admin settings directly to Supabase platform_settings
  const persistAdminCloudSettings = async (overrides?: {
    tgToken?: string;
    tgChatId?: string;
    phone?: string;
    hideClient?: boolean;
    visMode?: 'hidden_all' | 'visible_all' | 'custom_per_workshop';
    depPct?: number;
    successMessage?: string;
  }) => {
    if (!isSuperAdmin) return false;
    setSavingCloudSettings(true);
    setSettingsFeedback({ type: 'idle', text: '' });
    try {
      const freshBase =
        cloudSettingsRaw || (await fetchPlatformSettingsCloud(userEmail).catch(() => null)) || {};
      const nextToken = (overrides?.tgToken ?? adminTgBotToken).trim();
      const nextChatId = (overrides?.tgChatId ?? adminTgChatId).trim();
      const nextPhone = (overrides?.phone ?? adminSupportPhone).trim() || '201000996059';
      const nextVisMode = overrides?.visMode ?? clientVisibilityMode;
      const nextHideClient =
        overrides?.hideClient !== undefined ? overrides.hideClient : nextVisMode === 'hidden_all';
      const nextDepPct = Math.max(0, Math.min(100, Number(overrides?.depPct ?? depositPercent) || 0));
      const nextRatio = Math.round(nextDepPct) / 100;

      const existingBuilder = freshBase.marketBuilder || {};
      const existingWsSupp = existingBuilder.whatsappSupport || {
        enabled: true,
        label: 'تواصل معنا',
        phone: nextPhone,
      };

      const nextPayload = {
        ...freshBase,
        centralShippingPrivacy: nextHideClient,
        clientVisibilityMode: nextVisMode,
        advancePaymentRatio: nextRatio,
        marketBuilder: {
          ...existingBuilder,
          whatsappSupport: {
            ...existingWsSupp,
            enabled: true,
            phone: nextPhone,
            telegramBotToken: nextToken,
            telegramChatId: nextChatId,
          },
        },
        updatedAt: new Date().toISOString(),
      };

      const res = await savePlatformSettingsCloud(nextPayload, userEmail);
      if (res.success && res.cloudSynced) {
        setCloudSettingsRaw(nextPayload);
        setClientPrivacyActive(nextHideClient);
        await syncPlatformSettingsFromCloud().catch(() => {});
        playSuccessSound();
        setSettingsFeedback({
          type: 'success',
          text:
            overrides?.successMessage ||
            'تم حفظ الإعدادات سحابياً بنجاح ✅ وسمّعت فوراً في المنظومة والمتاجر.',
        });
        return true;
      }
      setSettingsFeedback({
        type: 'error',
        text: res.error || 'تعذر حفظ الإعدادات سحابياً — تأكد من الاتصال بالإنترنت وحاول مجدداً.',
      });
      return false;
    } catch {
      setSettingsFeedback({
        type: 'error',
        text: 'حدث خطأ أثناء الحفظ السحابي — حاول مرة أخرى.',
      });
      return false;
    } finally {
      setSavingCloudSettings(false);
    }
  };

  // 0. ضغط وتنظيف الصور القديمة الثقيلة في السحابة (نُقل هنا للأعلى مباشرةً!)
  const runCompressLegacyCloudMedia = async (): Promise<boolean> => {
    updateTask('compress', 'running', 'جاري فحص الصور الثقيلة المخزنة في قاعدة البيانات...');
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (!token) {
        updateTask('compress', 'error', 'يرجى تسجيل الدخول بحساب السوبر أدمن أولاً.');
        return false;
      }
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      let totalFixed = 0;
      let totalSavedKb = 0;
      let safetyLoops = 0;

      while (safetyLoops < 15) {
        safetyLoops += 1;
        const scanRes = await fetch('/api/admin/media/heavy-scan', { headers, cache: 'no-store' });
        const scanJson: any = await scanRes.json().catch(() => null);
        if (!scanRes.ok || !scanJson?.ok) {
          updateTask('compress', 'error', scanJson?.error || 'تعذر فحص الصور السحابية حالياً.');
          return false;
        }
        const batch: any[] = Array.isArray(scanJson.items) ? scanJson.items : [];
        if (batch.length === 0) break;

        for (const item of batch) {
          updateTask(
            'compress',
            'running',
            `جاري ضغط "${item.label}" (${item.sizeKb} ك.ب ← أقل من 95 ك.ب)... [تم تنظيف ${totalFixed}]`
          );
          const isLogo = item.column === 'logo_url' || item.column === 'personal_avatar';
          const compressed = await compressImageDataUrl(item.dataUrl, {
            maxWidth: isLogo ? 512 : 960,
            maxHeight: isLogo ? 512 : 960,
            targetMaxKb: isLogo ? 75 : 95,
            initialQuality: 0.78,
            preserveTransparency: item.column === 'logo_url',
          });
          const repRes = await fetch('/api/admin/media/replace-compressed', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              table: item.table,
              id: item.id,
              column: item.column,
              compressedDataUrl: compressed,
            }),
          });
          const repJson: any = await repRes.json().catch(() => null);
          if (repRes.ok && repJson?.ok) {
            totalFixed += 1;
            totalSavedKb += Math.max(0, Number(item.sizeKb || 0) - Number(repJson.newSizeKb || 80));
          }
        }
        if (scanJson.totalCount <= batch.length) break;
      }

      if (totalFixed === 0) {
        updateTask('compress', 'success', 'ممتاز! جميع الصور السحابية مضغوطة وخفيفة بالفعل ولا توجد صور ثقيلة.');
      } else {
        const savedMb = (totalSavedKb / 1024).toFixed(2);
        updateTask(
          'compress',
          'success',
          `تم ضغط وتنظيف ${totalFixed} صورة ثقيلة وتوفير ${savedMb} ميجا من السحابة بنجاح ✅`
        );
      }
      return true;
    } catch {
      updateTask('compress', 'error', 'تعذر الاتصال أثناء ضغط الصور السحابية.');
      return false;
    }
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
      if (isSuperAdmin) await loadAdminCloudSettings();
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
        if (await runCompressLegacyCloudMedia()) okCount++;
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

  // تفعيل وتجربة إشعارات المتصفح والأوردرات الفورية
  const handleEnableAndTestPush = async () => {
    if (testingPush) return;
    unlockAudioEngine();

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
        text: 'هذا المتصفح لا يدعم إشعارات الويب. يُنصح باستخدام Chrome أو تيليجرام الفوري بالأعلى.',
      });
      return;
    }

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
        text: 'المتصفح سبق ورفض الإشعارات لهذا الرابط. لتفعيلها: اضغط على أيقونة الإعدادات بجانب اسم الموقع بالأعلى ⇠ الأذونات ⇠ الإشعارات ⇠ سماح.',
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
              ? 'تم اختيار عدم السماح. يمكنك تفعيل الإشعارات لاحقاً من أيقونة الإعدادات بجانب رابط الموقع.'
              : 'لم يتم تأكيد السماح بالإشعارات — اضغط «سماح / Allow» عند ظهور رسالة المتصفح.',
        });
        return;
      }

      await subscribeToWebPush({ workshopId, email: userEmail, isSuperAdmin });
      const serverSent = await sendServerTestPush({ workshopId, email: userEmail, isSuperAdmin });

      if (serverSent) {
        playSuccessSound();
        setPushState({
          type: 'success',
          text: 'تم تفعيل الإشعارات وإرسال إشعار أوردر تجريبي فعلي لجهازك الآن ✅',
        });
      } else {
        await dispatchArtisanNotification('تأكيد تفعيل التنبيهات — الشمساوية', {
          body: 'تم تفعيل تنبيهات الطلبات بنجاح على هذا الجهاز.',
          kind: 'order',
          tag: `sync-center-test-${Date.now()}`,
        });
        setPushState({
          type: 'success',
          text: 'تم تفعيل الإشعارات وإرسال تنبيه تجريبي مباشر لجهازك الآن ✅',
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
    actionLabel: string;
    icon: React.ReactNode;
    onRun: () => void;
    adminOnly?: boolean;
    highlight?: boolean;
  }> = [
    {
      key: 'compress',
      title: 'ضغط وتنظيف الصور القديمة الآن',
      subtitle: 'فحص وضغط أي صور ثقيلة في السحابة تلقائياً إلى أقل من 95 ك.ب لتسريع المتاجر',
      actionLabel: 'ضغط وتنظيف',
      icon: <Minimize2 className="w-4 h-4 text-[#EA580C]" />,
      onRun: () => {
        runCompressLegacyCloudMedia().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
      adminOnly: true,
      highlight: true,
    },
    {
      key: 'images',
      title: 'ترحيل الصور إلى alshams-media',
      subtitle: 'نقل صور المنتجات والشعارات إلى التخزين السحابي السريع',
      actionLabel: 'ترحيل',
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
      actionLabel: 'مزامنة',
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
      actionLabel: 'مزامنة',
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
      actionLabel: 'مزامنة',
      icon: <Database className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />,
      onRun: () => {
        runWorkshopDataSync().then((ok) => {
          if (ok) playSuccessSound();
        });
      },
    },
  ];

  const visibleItems = syncItems.filter((item) => !item.adminOnly || isSuperAdmin);
  const isAdminTelegramConnected = Boolean(adminTgBotToken.trim() && adminTgChatId.trim());

  const tabs: Array<{ id: HubTab; label: string; icon: React.ReactNode; badge?: string; adminOnly?: boolean }> = [
    {
      id: 'sync',
      label: 'المزامنة والصور',
      icon: <RefreshCw className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'alerts',
      label: 'تيليجرام والإشعارات',
      icon: <Send className="w-3.5 h-3.5 shrink-0" />,
      badge: isSuperAdmin ? (isAdminTelegramConnected ? 'متصل' : 'غير مربوط') : undefined,
    },
    {
      id: 'privacy',
      label: 'الخصوصية والعربون',
      icon: <Shield className="w-3.5 h-3.5 shrink-0" />,
      adminOnly: true,
    },
  ];
  const visibleTabs = tabs.filter((t) => !t.adminOnly || isSuperAdmin);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !syncingAll && !savingCloudSettings) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 bg-[#0C1427] text-[#F7F3EA] border-b border-[#22355E]">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EA580C]/20 border border-[#EA580C]/50 flex items-center justify-center shrink-0">
                <Settings className={`w-4.5 h-4.5 text-[#FBBF24] ${syncingAll ? 'animate-spin' : ''}`} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black truncate">
                  مركز الإعدادات والمزامنة السحابية
                </h2>
                <p className="text-[11px] text-[#CBD5E1] truncate">
                  كل المزامنات وضغط الصور وتيليجرام والخصوصية والعربون في مكان واحد
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={syncingAll || savingCloudSettings}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Clean Tab Switcher */}
          <div className="flex items-center gap-1.5 px-3 sm:px-4 pb-3 overflow-x-auto">
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSettingsFeedback({ type: 'idle', text: '' });
                  }}
                  className={`flex-1 min-w-[110px] py-2 px-2.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#EA580C] text-white shadow-sm'
                      : 'bg-white/10 text-[#CBD5E1] hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-md font-black ${
                        isAdminTelegramConnected
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-amber-400/25 text-amber-200'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* TAB 1: المزامنة وضغط الصور */}
          {activeTab === 'sync' && (
            <>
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
                <span>{syncingAll ? 'جاري ضغط الصور ومزامنة كل الأنظمة...' : 'ضغط الصور ومزامنة الكل الآن'}</span>
              </button>

              <div className="space-y-2.5">
                {visibleItems.map((item) => {
                  const st = tasks[item.key];
                  const isBusy = st.status === 'running' || syncingAll;
                  return (
                    <div
                      key={item.key}
                      className={`rounded-2xl p-3 space-y-2 border ${
                        item.highlight
                          ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-400/60 dark:border-amber-700/60'
                          : 'bg-white dark:bg-[#091124] border-[#D4CCBC] dark:border-[#22355E]'
                      }`}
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
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black shrink-0 cursor-pointer transition disabled:opacity-55 whitespace-nowrap ${
                            item.highlight
                              ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                              : 'bg-[#EFE9DC] dark:bg-[#132040] hover:bg-[#EA580C] hover:text-white text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E]'
                          }`}
                        >
                          {st.status === 'running' ? 'جاري...' : item.actionLabel}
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
                  className="w-full py-2.5 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] hover:border-[#EA580C] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <CloudUpload className="w-3.5 h-3.5 text-[#1D3566] dark:text-[#FBBF24]" />
                  <span>فتح أداة النسخ الاحتياطي الكامل لبيانات الورشة</span>
                </button>
              )}
            </>
          )}

          {/* TAB 2: تيليجرام وإشعارات الموبايل (يعمل حتى لو المتصفح مغلق!) */}
          {activeTab === 'alerts' && (
            <div className="space-y-4">
              {isSuperAdmin && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                      <Send className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>بوت تيليجرام المركزي للإدارة (يعمل حتى والمتصفح مغلق)</span>
                    </span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${
                        isAdminTelegramConnected
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {loadingCloudSettings
                        ? 'جاري الفحص...'
                        : isAdminTelegramConnected
                        ? 'مربوط سحابياً ✅'
                        : 'غير مربوط بعد ⚠️'}
                    </span>
                  </div>

                  <WhatsAppFreeAlertConfigCard
                    botToken={adminTgBotToken}
                    chatId={adminTgChatId}
                    onChangeTelegram={(nextToken, nextChatId) => {
                      setAdminTgBotToken(nextToken);
                      setAdminTgChatId(nextChatId);
                    }}
                    onAutoSaveTelegram={async (nextToken, nextChatId) => {
                      setAdminTgBotToken(nextToken.trim());
                      setAdminTgChatId(nextChatId.trim());
                      await persistAdminCloudSettings({
                        tgToken: nextToken.trim(),
                        tgChatId: nextChatId.trim(),
                        successMessage:
                          'تم ربط وحفظ بوت تيليجرام الإدارة سحابياً ✅ — ستصلك كل طلبات السوق والمتاجر وتأكيدات العربون فوراً حتى لو المتصفح مغلق.',
                      });
                    }}
                    brandName="إدارة منظومة الشمساوية"
                    title="ربط بوت تيليجرام الرسمي للإدارة (مجاني 100% وفوري)"
                    subtitle="يصلك إشعار فوري خلال ثانية بأي طلب من سوق الشمساوية أو متاجر الفنانين مع رقم هاتف الفنان وكود العربون وتأكيدات الدفع — حتى لو المتصفح مغلق والتطبيق غير مثبت."
                    compact
                  />

                  {settingsFeedback.text && (
                    <p
                      className={`text-[11px] font-bold p-2.5 rounded-xl border leading-relaxed ${
                        settingsFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-800/60'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300/60 dark:border-rose-800/60'
                      }`}
                    >
                      {settingsFeedback.text}
                    </p>
                  )}
                </div>
              )}

              {/* قسم إشعارات المتصفح / Web Push */}
              <div className="rounded-2xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#EA580C]/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BellRing className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                      إشعارات المتصفح والتطبيق الفورية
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
                  بجانب تيليجرام، يمكنك تفعيل إشعارات الموبايل المباشرة للتطبيق لإرسال تنبيه فوري بالصوت والاهتزاز فور وصول أي طلب.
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
          )}

          {/* TAB 3: الخصوصية والعربون ورقم التحويل (للسوبر أدمن) */}
          {activeTab === 'privacy' && isSuperAdmin && (
            <div className="space-y-4">
              {loadingCloudSettings ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                  <span>جاري جلب الإعدادات السحابية الحالية...</span>
                </div>
              ) : (
                <>
                  {/* 1. خصوصية بيانات العميل عن الفنانين */}
                  <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#EA580C] shrink-0" />
                      <span className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        خصوصية بيانات العميل في طلبات سوق الشمساوية
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                      تحكم في إظهار أو إخفاء اسم ورقم وعنوان العميل عن الفنان عند الطلب من السوق المركزي (تصل بيانات العميل كاملة للإدارة في كل الأحوال).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'hidden_all', label: '🔒 إخفاء عن الكل', sub: 'تظهر للإدارة فقط' },
                          { id: 'visible_all', label: '👁️ إظهار للكل', sub: 'تظهر للفنان والإدارة' },
                          { id: 'custom_per_workshop', label: '⚙️ حسب كل ورشة', sub: 'إعداد مخصص' },
                        ] as const
                      ).map((opt) => {
                        const selected = clientVisibilityMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setClientVisibilityMode(opt.id);
                              setHideClientFromArtisans(opt.id === 'hidden_all');
                            }}
                            className={`p-2.5 rounded-xl border text-right transition cursor-pointer ${
                              selected
                                ? 'bg-[#EA580C]/10 border-[#EA580C] ring-1 ring-[#EA580C]/30'
                                : 'bg-[#F7F3EA] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E]'
                            }`}
                          >
                            <div className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA]">
                              {opt.label}
                            </div>
                            <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">{opt.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. نسبة العربون وكود التأكيد */}
                  <div className="rounded-2xl bg-white dark:bg-[#091124] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                          <Percent className="w-3.5 h-3.5 text-emerald-600" />
                          <span>نسبة العربون الإجباري (%)</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={depositPercent}
                          onChange={(e) => setDepositPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                          className="w-full h-10 px-3 rounded-xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black text-sm text-[#0C1427] dark:text-white"
                        />
                        <p className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                          الافتراضي 33% مع توليد كود تأكيد 6 أرقام تلقائياً (اجعلها 0 لإلغاء العربون).
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-sky-600" />
                          <span>رقم التحويل والدعم الرسمي</span>
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={adminSupportPhone}
                          onChange={(e) => setAdminSupportPhone(e.target.value)}
                          placeholder="201000996059"
                          className="w-full h-10 px-3 rounded-xl bg-[#F2ECE1] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] font-mono font-black text-sm text-[#0C1427] dark:text-white"
                        />
                        <p className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                          يظهر للعملاء للتواصل السريع وإرسال إيصال التحويل.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* حفظ سحابي فوري */}
                  <button
                    type="button"
                    disabled={savingCloudSettings}
                    onClick={() =>
                      void persistAdminCloudSettings({
                        hideClient: hideClientFromArtisans,
                        visMode: clientVisibilityMode,
                        depPct: depositPercent,
                        phone: adminSupportPhone,
                      })
                    }
                    className="w-full py-3 px-4 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer transition"
                  >
                    {savingCloudSettings ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Save className="w-4 h-4 shrink-0" />
                    )}
                    <span>{savingCloudSettings ? 'جاري الحفظ في السحابة...' : 'حفظ إعدادات الخصوصية والعربون سحابياً'}</span>
                  </button>

                  {settingsFeedback.text && (
                    <p
                      className={`text-[11px] font-bold p-2.5 rounded-xl border leading-relaxed ${
                        settingsFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-800/60'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300/60 dark:border-rose-800/60'
                      }`}
                    >
                      {settingsFeedback.text}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
