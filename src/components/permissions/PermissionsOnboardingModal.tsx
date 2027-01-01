import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Mic,
  Bell,
  Camera,
  MapPin,
  Database,
  Layers,
  BatteryCharging,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  X,
  RefreshCw,
  Volume2,
  Volume1,
  VolumeX,
  Vibrate,
  BellRing,
  Settings,
  Info,
} from 'lucide-react';
import {
  checkBrowserPermissions,
  registerServiceWorker,
  requestMicrophonePermission,
  requestCameraPermission,
  requestNotificationPermission,
  requestGeolocationPermission,
  requestPersistentStorage,
  getInternalStorageQuotaSummary,
  subscribeToWebPush,
  getSavedWorkshopGeolocation,
  BrowserPermissionsState,
} from '../../lib/pushNotifications';
import {
  isAndroidNativeApp,
  getNativePermissionsStatus,
  requestNativeNotifications,
  requestNativeMicrophone,
  requestNativeCamera,
  requestNativeGeolocation,
  requestNativeOverlay,
  requestNativeBatteryExemption,
  ensureUnifiedNativeService,
  openNativeAppSettings,
  openKeepAliveGuideModal,
  setNativeJewelVisibilityMode,
  NativePermissionsStatus,
} from '../../lib/shamsNativeBridge';
import {
  getJewelVisibilityPrefs,
  setJewelVisibilityPrefs,
  JewelVisibilityPrefs,
} from '../../lib/jewelVisibilityPrefs';
import {
  playSuccessSound,
  isSoundEnabled,
  setSoundEnabled,
  getNotificationVolumeLevel,
  setNotificationVolumeLevel,
  isVibrationEnabled,
  setVibrationEnabled,
  triggerStrongVibration,
  unlockAudioEngine,
  NotificationVolumeLevel,
} from '../../lib/sounds';
import { UserProfile, isUserAdmin } from '../../types';
import { ShamsSwitch } from '../ui/ShamsSwitch';

interface PermissionsOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInitialOnboarding?: boolean;
  profile?: UserProfile | null;
  /** When true, renders inline inside the unified «الإعدادات والأذونات» hub without a modal overlay */
  embedded?: boolean;
}

type PermissionRowStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

type PermissionKey =
  | 'notifications'
  | 'microphone'
  | 'camera'
  | 'geolocation'
  | 'persistentStorage'
  | 'overlay'
  | 'batteryOptimization';

interface PermissionRowConfig {
  key: PermissionKey;
  title: string;
  description: string;
  status: PermissionRowStatus;
  icon: React.ReactNode;
  androidOnly?: boolean;
  extraMeta?: string;
}

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export const PermissionsOnboardingModal: React.FC<PermissionsOnboardingModalProps> = ({
  isOpen,
  onClose,
  isInitialOnboarding = false,
  profile = null,
  embedded = false,
}) => {
  const isAndroidNative = isAndroidNativeApp();

  const [permissions, setPermissions] = useState<BrowserPermissionsState>({
    notifications: 'unsupported',
    microphone: 'unsupported',
    camera: 'unsupported',
    geolocation: 'unsupported',
    persistentStorage: false,
  });
  const [nativePerms, setNativePerms] = useState<NativePermissionsStatus | null>(null);

  const [loadingKey, setLoadingKey] = useState<PermissionKey | null>(null);
  const [masterRunning, setMasterRunning] = useState<boolean>(false);
  const [masterSwitchRequested, setMasterSwitchRequested] = useState<boolean>(false);
  const [activeSettingsGuideKey, setActiveSettingsGuideKey] = useState<PermissionKey | null>(null);

  const cancelMasterRef = useRef<boolean>(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'info' | 'warn'; text: string } | null>(
    null
  );
  const [locationDetails, setLocationDetails] = useState<{ lat: number; lng: number } | null>(
    () => {
      const saved = getSavedWorkshopGeolocation();
      return saved ? { lat: saved.lat, lng: saved.lng } : null;
    }
  );
  const [storageQuota, setStorageQuota] = useState<{ usageMb: number; quotaMb: number } | null>(
    null
  );

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [volumeLevel, setVolumeLevel] = useState<NotificationVolumeLevel>(() =>
    getNotificationVolumeLevel()
  );
  const [vibrationOn, setVibrationOn] = useState<boolean>(() => isVibrationEnabled());
  const [jewelPrefs, setJewelPrefs] = useState<JewelVisibilityPrefs>(() =>
    getJewelVisibilityPrefs()
  );

  const showTempNotice = useCallback(
    (type: 'success' | 'info' | 'warn', text: string, ms = 5500) => {
      setNotice({ type, text });
      window.setTimeout(() => {
        setNotice((curr) => (curr?.text === text ? null : curr));
      }, ms);
    },
    []
  );

  const refreshStatuses = useCallback(async () => {
    const [browserState, nativeState, quota] = await Promise.all([
      checkBrowserPermissions(),
      isAndroidNative ? getNativePermissionsStatus() : Promise.resolve(null),
      getInternalStorageQuotaSummary(),
    ]);
    setPermissions(browserState);
    setNativePerms(nativeState);
    if (quota) setStorageQuota(quota);
    const savedGeo = getSavedWorkshopGeolocation();
    if (savedGeo) {
      setLocationDetails({ lat: savedGeo.lat, lng: savedGeo.lng });
    }
    return { browserState, nativeState };
  }, [isAndroidNative]);

  useEffect(() => {
    if (!isOpen) return;
    cancelMasterRef.current = false;
    void refreshStatuses();
    setSoundOn(isSoundEnabled());
    setVolumeLevel(getNotificationVolumeLevel());
    setVibrationOn(isVibrationEnabled());
    setJewelPrefs(getJewelVisibilityPrefs());

    // Re-check permissions when user returns from Android App Settings or browser settings
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatuses();
      }
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    return () => {
      cancelMasterRef.current = true;
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [isOpen, refreshStatuses]);

  if (!isOpen) return null;

  const pushIdentity = {
    workshopId: profile?.workshopId || profile?.id || '',
    email: profile?.email || '',
    isSuperAdmin: profile ? isUserAdmin(profile) : false,
  };

  // Resolve real status per permission (uses real Android OS runtime status inside APK!)
  const resolveNotificationStatus = (): PermissionRowStatus => {
    if (isAndroidNative && nativePerms) {
      return nativePerms.notifications ? 'granted' : 'prompt';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      return 'prompt';
    }
    return permissions.notifications;
  };

  const resolveMicStatus = (): PermissionRowStatus => {
    if (isAndroidNative && nativePerms && typeof nativePerms.microphone === 'boolean') {
      return nativePerms.microphone ? 'granted' : 'prompt';
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    return permissions.microphone;
  };

  const resolveCameraStatus = (): PermissionRowStatus => {
    if (isAndroidNative && nativePerms && typeof nativePerms.camera === 'boolean') {
      return nativePerms.camera ? 'granted' : 'prompt';
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    return permissions.camera;
  };

  const resolveGeoStatus = (): PermissionRowStatus => {
    if (isAndroidNative && nativePerms && typeof nativePerms.geolocation === 'boolean') {
      return nativePerms.geolocation ? 'granted' : 'prompt';
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return 'unsupported';
    }
    if (permissions.geolocation === 'denied') return 'denied';
    if (permissions.geolocation === 'granted' || !!locationDetails) return 'granted';
    return permissions.geolocation;
  };

  const resolveStorageStatus = (): PermissionRowStatus => {
    // Native Android APK & Desktop Electron own permanent app storage natively
    if (
      isAndroidNative ||
      (typeof window !== 'undefined' && (window as any)?.alshamsDesktop?.isDesktop === true)
    ) {
      return 'granted';
    }
    if (typeof window === 'undefined') {
      return 'unsupported';
    }
    return permissions.persistentStorage ? 'granted' : 'prompt';
  };

  const resolveOverlayStatus = (): PermissionRowStatus => {
    if (!isAndroidNative) return 'unsupported';
    return nativePerms?.overlay ? 'granted' : 'prompt';
  };

  const resolveBatteryStatus = (): PermissionRowStatus => {
    if (!isAndroidNative) return 'unsupported';
    return nativePerms?.batteryOptimization ? 'granted' : 'prompt';
  };

  const allRows: PermissionRowConfig[] = [
    {
      key: 'notifications',
      title: 'الإشعارات',
      description: 'تنبيهات الأوردرات الجديدة والمواعيد والرسائل حتى والتطبيق في الخلفية.',
      status: resolveNotificationStatus(),
      icon: <Bell className="w-4 h-4 text-[#EA580C]" />,
    },
    {
      key: 'microphone',
      title: 'الميكروفون',
      description: 'الإملاء الصوتي والتحدث المباشر مع صقر وشموسة بدون كتابة.',
      status: resolveMicStatus(),
      icon: <Mic className="w-4 h-4 text-[#EA580C]" />,
    },
    {
      key: 'camera',
      title: 'الكاميرا',
      description: 'تصوير المشغولات والمنتجات ومسح الباركود داخل الورشة والمتجر.',
      status: resolveCameraStatus(),
      icon: <Camera className="w-4 h-4 text-[#EA580C]" />,
    },
    {
      key: 'geolocation',
      title: 'الموقع (اللوكيشن)',
      description: 'تحديد موقع الورشة الجغرافي لتسهيل الشحن ونطاق التوصيل للعملاء.',
      status: resolveGeoStatus(),
      icon: <MapPin className="w-4 h-4 text-[#EA580C]" />,
      extraMeta: locationDetails
        ? `الإحداثيات المحفوظة: ${locationDetails.lat.toFixed(3)}, ${locationDetails.lng.toFixed(3)}`
        : undefined,
    },
    {
      key: 'persistentStorage',
      title: 'التخزين الداخلي (حفظ الأوفلاين)',
      description: 'تفعيل وحماية التخزين المحلي للورشة والمسودات والعمل بدون إنترنت.',
      status: resolveStorageStatus(),
      icon: <Database className="w-4 h-4 text-[#EA580C]" />,
      extraMeta: storageQuota
        ? `المساحة المتاحة: ${
            storageQuota.quotaMb >= 1024
              ? `${(storageQuota.quotaMb / 1024).toFixed(1)} جيجابايت`
              : `${storageQuota.quotaMb} ميجابايت`
          } (مستخدم: ${storageQuota.usageMb} ميجابايت)`
        : undefined,
    },
    // Android-only native permissions — hidden completely on Web
    ...(isAndroidNative
      ? [
          {
            key: 'overlay' as const,
            title: 'الظهور فوق التطبيقات',
            description: 'إظهار جوهرة الشمساوية السريعة فوق التطبيقات لالتقاط الأوردرات فوراً.',
            status: resolveOverlayStatus(),
            icon: <Layers className="w-4 h-4 text-[#EA580C]" />,
            androidOnly: true,
          },
          {
            key: 'batteryOptimization' as const,
            title: 'استثناء تحسين البطارية',
            description: 'ضمان استمرار وصول إشعارات الأوردرات الفورية وعدم إيقاف التطبيق بالخلفية.',
            status: resolveBatteryStatus(),
            icon: <BatteryCharging className="w-4 h-4 text-[#EA580C]" />,
            androidOnly: true,
          },
        ]
      : []),
  ];

  const supportedRows = allRows.filter((r) => r.status !== 'unsupported');
  const allSupportedGranted =
    supportedRows.length > 0 && supportedRows.every((r) => r.status === 'granted');
  const grantedCount = supportedRows.filter((r) => r.status === 'granted').length;

  const requestSinglePermission = async (
    key: PermissionKey,
    silent = false
  ): Promise<boolean> => {
    setLoadingKey(key);
    setActiveSettingsGuideKey(null);
    try {
      if (key === 'notifications') {
        unlockAudioEngine();
        if (isAndroidNative) {
          const nativeGranted = await requestNativeNotifications();
          if (nativeGranted) {
            localStorage.setItem('alshams_notifications_granted', 'true');
            await ensureUnifiedNativeService().catch(() => false);
            await subscribeToWebPush(pushIdentity).catch(() => false);
            if (!silent) {
              playSuccessSound();
              showTempNotice('success', 'تم تفعيل إذن الإشعارات بنجاح.');
            }
            return true;
          }
          if (!silent) {
            showTempNotice(
              'warn',
              'لم يتم السماح بالإشعارات — يمكنك تفعيلها من «افتح إعدادات الجهاز».'
            );
          }
          return false;
        }
        await registerServiceWorker().catch(() => null);
        const granted = await requestNotificationPermission();
        if (granted) {
          localStorage.setItem('alshams_notifications_granted', 'true');
          await subscribeToWebPush(pushIdentity).catch(() => false);
          if (!silent) {
            playSuccessSound();
            showTempNotice('success', 'تم تفعيل إذن الإشعارات بنجاح.');
          }
          return true;
        }
        if (!silent) {
          showTempNotice(
            'warn',
            'تم رفض إذن الإشعارات — يمكنك تفعيله من «افتح إعدادات الجهاز».'
          );
        }
        return false;
      }

      if (key === 'microphone') {
        const granted = isAndroidNative
          ? await requestNativeMicrophone()
          : await requestMicrophonePermission();
        if (granted) {
          if (!silent) {
            playSuccessSound();
            showTempNotice('success', 'تم تفعيل إذن الميكروفون بنجاح.');
          }
          return true;
        }
        if (!silent) {
          showTempNotice(
            'warn',
            'تعذر تفعيل الميكروفون — تأكد من السماح به من إعدادات الجهاز.'
          );
        }
        return false;
      }

      if (key === 'camera') {
        const granted = isAndroidNative
          ? await requestNativeCamera()
          : await requestCameraPermission();
        if (granted) {
          if (!silent) {
            playSuccessSound();
            showTempNotice('success', 'تم تفعيل إذن الكاميرا بنجاح.');
          }
          return true;
        }
        if (!silent) {
          showTempNotice(
            'warn',
            'تعذر تفعيل الكاميرا — تأكد من السماح بها من إعدادات الجهاز.'
          );
        }
        return false;
      }

      if (key === 'geolocation') {
        if (isAndroidNative) {
          const nativeGeo = await requestNativeGeolocation();
          if (nativeGeo) {
            // Capture coordinates softly in the background without failing permission if indoors
            void requestGeolocationPermission()
              .then((loc) => {
                if (loc) setLocationDetails(loc);
              })
              .catch(() => {});
            if (!silent) {
              playSuccessSound();
              showTempNotice('success', 'تم تفعيل إذن الموقع بنجاح.');
            }
            return true;
          }
          if (!silent) {
            showTempNotice(
              'warn',
              'لم يتم السماح بقراءة الموقع — تأكد من السماح به من إعدادات الجهاز.'
            );
          }
          return false;
        }
        const loc = await requestGeolocationPermission();
        if (loc) {
          setLocationDetails(loc);
          if (!silent) {
            playSuccessSound();
            showTempNotice('success', 'تم تفعيل إذن الموقع وحفظ موقع الورشة بنجاح.');
          }
          return true;
        }
        if (!silent) {
          showTempNotice(
            'warn',
            'لم يتم السماح بقراءة الموقع — تأكد من تشغيل GPS والسماح للموقع.'
          );
        }
        return false;
      }

      if (key === 'persistentStorage') {
        if (isAndroidNative) {
          try {
            localStorage.setItem('alshams_internal_storage_enabled_v1', 'true');
          } catch {}
          if (!silent) {
            playSuccessSound();
            showTempNotice('success', 'التخزين الداخلي للتطبيق مفعّل ويعمل بالكامل للأوفلاين.');
          }
          return true;
        }
        const persisted = await requestPersistentStorage();
        const quota = await getInternalStorageQuotaSummary();
        if (quota) setStorageQuota(quota);
        if (persisted) {
          setPermissions((prev) => ({ ...prev, persistentStorage: true }));
          if (!silent) {
            playSuccessSound();
            showTempNotice(
              'success',
              quota
                ? `تم تفعيل التخزين الداخلي وحفظ الأوفلاين بنجاح (المتاح: ${
                    quota.quotaMb >= 1024
                      ? `${(quota.quotaMb / 1024).toFixed(1)} جيجابايت`
                      : `${quota.quotaMb} ميجابايت`
                  }).`
                : 'تم تفعيل التخزين الداخلي وحماية بيانات الأوفلاين بنجاح.'
            );
          }
          return true;
        }
        if (!silent) {
          showTempNotice(
            'warn',
            'تعذر الكتابة في التخزين الداخلي — تأكد أنك لا تستخدم التصفح الخفي وأن هناك مساحة متاحة على الجهاز.'
          );
        }
        return false;
      }

      if (key === 'overlay') {
        const ok = await requestNativeOverlay();
        if (!silent) {
          showTempNotice(
            'info',
            ok
              ? 'تم فتح إعداد «الظهور فوق التطبيقات» — فعّله ثم ارجع للتطبيق لتحديث الحالة تلقائياً.'
              : 'تعذر فتح إعداد الظهور فوق التطبيقات على هذا الجهاز.'
          );
        }
        return ok;
      }

      if (key === 'batteryOptimization') {
        const ok = await requestNativeBatteryExemption();
        if (!silent) {
          showTempNotice(
            'info',
            ok
              ? 'تم طلب استثناء تحسين البطارية — وافق عليه لضمان وصول الإشعارات بالخلفية.'
              : 'تعذر فتح إعداد استثناء تحسين البطارية على هذا الجهاز.'
          );
        }
        return ok;
      }

      return false;
    } finally {
      await refreshStatuses();
      setLoadingKey(null);
    }
  };

  const handleOpenDeviceSettings = async (key: PermissionKey) => {
    if (isAndroidNative) {
      const opened = await openNativeAppSettings();
      if (opened) {
        showTempNotice(
          'info',
          'تم فتح إعدادات التطبيق في جهازك — عدّل الإذن المطلوب ثم ارجع للتطبيق وستتحدّث الحالة تلقائياً.'
        );
        return;
      }
    }
    setActiveSettingsGuideKey((curr) => (curr === key ? null : key));
  };

  const handleToggleSinglePermission = async (row: PermissionRowConfig, nextChecked: boolean) => {
    if (row.status === 'unsupported' || masterRunning || loadingKey !== null) return;

    // Turning ON -> request permission
    if (nextChecked) {
      if (row.status === 'denied') {
        await handleOpenDeviceSettings(row.key);
        showTempNotice(
          'warn',
          `إذن «${row.title}» مرفوض من النظام حالياً — افتح إعدادات الجهاز لتفعيله.`
        );
        return;
      }
      await requestSinglePermission(row.key, false);
      return;
    }

    // Turning OFF on an already-granted OS permission -> OS does not allow programmatic revocation
    setActiveSettingsGuideKey(row.key);
    showTempNotice(
      'info',
      `إذن «${row.title}» ممنوح من نظام التشغيل ولا يمكن سحبه برمجياً — لإيقافه اضغط «افتح إعدادات الجهاز».`
    );
  };

  const handleToggleMasterSwitch = async (nextChecked: boolean) => {
    // Turning OFF: never revokes granted permissions — stops any pending sequential requests
    if (!nextChecked) {
      cancelMasterRef.current = true;
      setMasterSwitchRequested(false);
      setMasterRunning(false);
      showTempNotice(
        'info',
        'تم إيقاف طلب الأذونات الجديدة فقط. الأذونات الممنوحة سابقاً تظل كما هي ويمكن تعديلها من إعدادات الجهاز.'
      );
      return;
    }

    // Turning ON: request permissions strictly sequentially using fresh OS state before each step
    cancelMasterRef.current = false;
    setMasterSwitchRequested(true);
    setMasterRunning(true);

    setSoundEnabled(true);
    setSoundOn(true);
    setVibrationEnabled(true);
    setVibrationOn(true);

    const sequence: PermissionKey[] = isAndroidNative
      ? ['notifications', 'microphone', 'camera', 'geolocation', 'overlay', 'batteryOptimization']
      : ['notifications', 'microphone', 'camera', 'geolocation', 'persistentStorage'];

    let newlyGranted = 0;

    for (const key of sequence) {
      if (cancelMasterRef.current) break;

      const latest = await refreshStatuses();
      const isAlreadyGranted = (() => {
        if (isAndroidNative && latest.nativeState) {
          if (key === 'notifications') return Boolean(latest.nativeState.notifications);
          if (key === 'microphone') return Boolean(latest.nativeState.microphone);
          if (key === 'camera') return Boolean(latest.nativeState.camera);
          if (key === 'geolocation') return Boolean(latest.nativeState.geolocation);
          if (key === 'overlay') return Boolean(latest.nativeState.overlay);
          if (key === 'batteryOptimization') return Boolean(latest.nativeState.batteryOptimization);
          if (key === 'persistentStorage') return true;
        }
        const b = latest.browserState;
        if (key === 'notifications') return b.notifications === 'granted';
        if (key === 'microphone') return b.microphone === 'granted';
        if (key === 'camera') return b.camera === 'granted';
        if (key === 'geolocation') return b.geolocation === 'granted';
        if (key === 'persistentStorage') return Boolean(b.persistentStorage);
        return false;
      })();

      if (isAlreadyGranted) {
        continue;
      }

      const ok = await requestSinglePermission(key, true);
      if (ok) newlyGranted += 1;

      if (cancelMasterRef.current) break;

      // On Android, overlay / battery open external system settings; stop cleanly so user returns to app
      if (isAndroidNative && (key === 'overlay' || key === 'batteryOptimization')) {
        break;
      }
      await sleep(260);
    }

    setMasterRunning(false);
    setMasterSwitchRequested(false);
    await refreshStatuses();

    if (cancelMasterRef.current) {
      return;
    }

    if (newlyGranted > 0) {
      playSuccessSound();
      showTempNotice(
        'success',
        `تم تفعيل الأذونات بنجاح (تم منح ${newlyGranted} إذن جديد).`
      );
    } else {
      showTempNotice(
        'info',
        'تمت مراجعة جميع الأذونات على جهازك — يمكنك تعديل أي إذن مرفوض من «افتح إعدادات الجهاز».'
      );
    }
  };

  const handleVolumeChange = (mode: 'max' | 'normal' | 'soft' | 'mute') => {
    unlockAudioEngine();
    if (mode === 'mute') {
      setSoundEnabled(false);
      setSoundOn(false);
      showTempNotice('info', 'تم كتم أصوات الإشعارات الداخلية.', 3000);
      return;
    }
    setSoundEnabled(true);
    setSoundOn(true);
    setNotificationVolumeLevel(mode);
    setVolumeLevel(mode);
  };

  const handleToggleVibration = (next: boolean) => {
    setVibrationEnabled(next);
    setVibrationOn(next);
    if (next) {
      triggerStrongVibration('success');
      showTempNotice('success', 'تم تفعيل الاهتزاز القوي للأوردرات الجديدة!', 2800);
    } else {
      showTempNotice('info', 'تم إيقاف الاهتزاز.', 2500);
    }
  };

  const handleClose = () => {
    cancelMasterRef.current = true;
    localStorage.setItem('alshams_permissions_prompted', 'true');
    onClose();
  };

  const activeVolumeKey = !soundOn ? 'mute' : volumeLevel;
  const masterChecked = allSupportedGranted || masterRunning || masterSwitchRequested;

  const getStatusLabel = (status: PermissionRowStatus): { text: string; className: string } => {
    if (status === 'granted') {
      return {
        text: 'ممنوح',
        className:
          'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      };
    }
    if (status === 'denied') {
      return {
        text: 'مرفوض',
        className:
          'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
      };
    }
    if (status === 'unsupported') {
      return {
        text: 'غير مدعوم على هذا الجهاز',
        className:
          'bg-stone-200 text-stone-700 border-stone-300 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
      };
    }
    return {
      text: 'بانتظار التفعيل',
      className:
        'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
    };
  };

  const bodyContent = (
    <>
      {/* Live Notice Banner */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
              : notice.type === 'warn'
              ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
              : 'bg-white border-stone-200 text-stone-800 dark:bg-stone-800 dark:border-stone-700 dark:text-stone-200'
          }`}
        >
          {notice.type === 'warn' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          ) : notice.type === 'info' ? (
            <Info className="w-4 h-4 shrink-0 text-[#EA580C]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span className="leading-relaxed">{notice.text}</span>
        </div>
      )}

      {/* Body */}
      <div className={embedded ? 'space-y-4' : 'p-4 sm:p-6 overflow-y-auto space-y-4 flex-1'}>
          {/* 1. MASTER SWITCH CARD */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border-2 border-[#EA580C]/40 p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/30 flex items-center justify-center shrink-0">
                  {masterRunning ? (
                    <RefreshCw className="w-5 h-5 text-[#EA580C] animate-spin" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-[#EA580C]" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-[#0B152B] dark:text-white">
                    تفعيل كل الأذونات
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                    {masterRunning
                      ? 'جاري طلب الأذونات واحداً تلو الآخر بالتتابع...'
                      : 'يطلب الأذونات المتاحة على جهازك واحداً تلو الآخر بالتتابع (وليس دفعة واحدة).'}
                  </p>
                </div>
              </div>

              <ShamsSwitch
                checked={masterChecked}
                onChange={(next) => void handleToggleMasterSwitch(next)}
                ariaLabel="تفعيل كل الأذونات"
              />
            </div>

            {/* Clear written note about turning OFF the master switch */}
            <div className="rounded-xl bg-[#FAF6EE] dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed">
              <Info className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
              <span>
                <strong>ملاحظة مهمة:</strong> إيقاف «تفعيل كل الأذونات» يوقف طلب أي أذونات جديدة
                فقط، ولا يسحب الأذونات التي وافقت عليها بالفعل من النظام — لإلغاء أي إذن ممنوح،
                يمكنك تعديله من إعدادات الجهاز أو المتصفح.
              </span>
            </div>
          </div>

          {/* 2. UNIFIED INDIVIDUAL PERMISSIONS LIST */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 bg-[#FAF6EE]/70 dark:bg-stone-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                <h3 className="text-xs sm:text-sm font-black text-[#0B152B] dark:text-white">
                  الأذونات الفردية ({allRows.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void refreshStatuses()}
                disabled={masterRunning || loadingKey !== null}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-[#EA580C] text-stone-700 dark:text-stone-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                <span>تحديث الحالة</span>
              </button>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-stone-700/70">
              {allRows.map((row) => {
                const isBusy = loadingKey === row.key;
                const badge = getStatusLabel(row.status);
                const isDenied = row.status === 'denied';
                const isUnsupported = row.status === 'unsupported';
                const isChecked = row.status === 'granted';
                const showGuide = activeSettingsGuideKey === row.key;

                return (
                  <div key={row.key} className="px-4 py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#FAF6EE] dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex items-center justify-center shrink-0 mt-0.5">
                          {isBusy ? (
                            <RefreshCw className="w-4 h-4 text-[#EA580C] animate-spin" />
                          ) : (
                            row.icon
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-[#0B152B] dark:text-white">
                              {row.title}
                            </span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${badge.className}`}
                            >
                              {badge.text}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                            {row.description}
                          </p>
                          {row.extraMeta && (
                            <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                              {row.extraMeta}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        <ShamsSwitch
                          checked={isChecked}
                          disabled={isUnsupported || isBusy || masterRunning}
                          onChange={(next) => void handleToggleSinglePermission(row, next)}
                          ariaLabel={`تبديل إذن ${row.title}`}
                        />
                      </div>
                    </div>

                    {/* Permanent denial or settings guidance */}
                    {(isDenied || showGuide) && (
                      <div className="mr-12 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <p className="text-[11px] text-amber-950 dark:text-amber-200 leading-relaxed">
                          {isAndroidNative
                            ? isDenied
                              ? `إذن «${row.title}» مرفوض من النظام — افتح إعدادات التطبيق لتفعيله.`
                              : `لتغيير أو إلغاء إذن «${row.title}»، يمكنك التحكم فيه مباشرة من إعدادات التطبيق في جهازك.`
                            : `من المتصفح: اضغط أيقونة القفل أو الإعدادات (🔒) بجانب رابط الموقع بالأعلى، ثم عدّل إذن «${row.title}» واضغط «تحديث الحالة».`}
                        </p>
                        {isAndroidNative ? (
                          <button
                            type="button"
                            onClick={() => void handleOpenDeviceSettings(row.key)}
                            className="px-3 py-1.5 rounded-xl bg-[#0B152B] hover:bg-[#162749] text-white text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <Settings className="w-3.5 h-3.5 text-[#FB923C]" />
                            <span>افتح إعدادات الجهاز</span>
                          </button>
                        ) : (
                          isDenied && (
                            <button
                              type="button"
                              onClick={() => void handleOpenDeviceSettings(row.key)}
                              className="px-3 py-1.5 rounded-xl bg-[#0B152B] hover:bg-[#162749] text-white text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <Settings className="w-3.5 h-3.5 text-[#FB923C]" />
                              <span>افتح إعدادات الجهاز</span>
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. SOUND VOLUME & VIBRATION CONTROLS */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#EA580C]" />
                <h3 className="text-sm font-black text-[#0B152B] dark:text-white">
                  قوة صوت جرس الأوردرات والاهتزاز
                </h3>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Vibrate className="w-3.5 h-3.5 text-[#EA580C]" />
                <ShamsSwitch
                  size="sm"
                  checked={vibrationOn}
                  onChange={handleToggleVibration}
                  label={vibrationOn ? 'الاهتزاز القوي: شغّال' : 'الاهتزاز: متوقف'}
                  ariaLabel="تفعيل أو إيقاف الاهتزاز القوي للأوردرات"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'max', label: 'عالي جداً', icon: Volume2 },
                  { id: 'normal', label: 'متوسط', icon: Volume1 },
                  { id: 'soft', label: 'هادئ', icon: Volume1 },
                  { id: 'mute', label: 'كتم', icon: VolumeX },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = activeVolumeKey === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleVolumeChange(opt.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1 cursor-pointer ${
                      active
                        ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-sm'
                        : 'bg-[#FAF6EE] dark:bg-stone-900 text-[#0B152B] dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-[#EA580C]/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. AL-SHAMS JEWEL FLOATING VISIBILITY CONTROLS */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0B2C2D] border border-[#FBBF24]/50 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                  <img
                    src="/jewel_falcon_icon.png"
                    alt="جوهرة الشمساوية"
                    className="w-8 h-8 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-black text-[#0B152B] dark:text-white">
                      جوهرة الشمساوية العايمة
                    </h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FAF6EE] dark:bg-stone-900 text-[#0B152B] dark:text-amber-300 border border-stone-200 dark:border-stone-700">
                      {jewelPrefs.showInsideApp && jewelPrefs.showOutsideApp
                        ? 'تظهر داخل التطبيق وخارجه'
                        : !jewelPrefs.showInsideApp && jewelPrefs.showOutsideApp
                        ? 'تظهر خارج التطبيق فقط بعد الإغلاق'
                        : jewelPrefs.showInsideApp && !jewelPrefs.showOutsideApp
                        ? 'تظهر داخل التطبيق فقط'
                        : 'مخفية حالياً'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 leading-relaxed">
                    تحكّم في ظهور الجوهرة على طرف الشاشة وأنت شغال داخل التطبيق أو بعد إغلاقه لمتابعة الإشعارات والرسائل فوراً بدون فتح التطبيق.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {/* Switch 1: Inside App */}
              <div className="rounded-xl bg-[#FAF6EE] dark:bg-stone-900/80 border border-stone-200/90 dark:border-stone-700 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#0B152B] dark:text-white">
                    إظهار جوهرة الشمساوية داخل التطبيق
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 leading-snug">
                    لو قفلته هتختفي الجوهرة وأنت شغال جوه التطبيق عشان الشاشة تفضل أوسع، وتقدر ترجعها في أي وقت.
                  </p>
                </div>
                <div className="shrink-0">
                  <ShamsSwitch
                    size="md"
                    checked={jewelPrefs.showInsideApp}
                    onChange={(nextVal) => {
                      const updated = setJewelVisibilityPrefs({ showInsideApp: nextVal });
                      setJewelPrefs(updated);
                      void setNativeJewelVisibilityMode(updated);
                      showTempNotice(
                        'info',
                        nextVal
                          ? 'تم إظهار جوهرة الشمساوية داخل التطبيق.'
                          : 'تم إخفاء جوهرة الشمساوية أثناء العمل داخل التطبيق.'
                      );
                    }}
                    ariaLabel="إظهار أو إخفاء جوهرة الشمساوية داخل التطبيق"
                  />
                </div>
              </div>

              {/* Switch 2: Outside App (System Floating Overlay after closing app) */}
              <div className="rounded-xl bg-[#FAF6EE] dark:bg-stone-900/80 border border-stone-200/90 dark:border-stone-700 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-[#0B152B] dark:text-white">
                      إظهار جوهرة الشمساوية خارج التطبيق (بعد الإغلاق)
                    </span>
                    {!isAndroidNative && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                        لتطبيق الأندرويد
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 leading-snug">
                    تفضل الجوهرة مستخبية بنعومة على طرف الشاشة بعد قفل التطبيق، ومع أي إشعار تفتحلك شريط الأيقونات العائم (المتجر الخاص، السوق، الأدمن، العيلة) بدون ما تدخّلك التطبيق.
                  </p>
                </div>
                <div className="shrink-0">
                  <ShamsSwitch
                    size="md"
                    checked={jewelPrefs.showOutsideApp}
                    onChange={async (nextVal) => {
                      const updated = setJewelVisibilityPrefs({ showOutsideApp: nextVal });
                      setJewelPrefs(updated);
                      if (isAndroidNative && nextVal && !nativePerms?.overlay) {
                        await requestNativeOverlay();
                      }
                      await setNativeJewelVisibilityMode(updated);
                      showTempNotice(
                        'info',
                        nextVal
                          ? 'تم تفعيل ظهور الجوهرة على طرف الشاشة بعد إغلاق التطبيق.'
                          : 'تم إيقاف ظهور الجوهرة خارج التطبيق.'
                      );
                    }}
                    ariaLabel="إظهار أو إخفاء جوهرة الشمساوية خارج التطبيق بعد الإغلاق"
                  />
                </div>
              </div>
            </div>

            {isAndroidNative && (
              <button
                type="button"
                onClick={() => openKeepAliveGuideModal()}
                className="w-full py-2.5 px-3.5 rounded-xl bg-[#0B152B] hover:bg-[#162749] text-white text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <BatteryCharging className="w-4 h-4 text-[#FBBF24]" />
                <span>دليل بقاء الجوهرة والإشعارات شغالة في الخلفية</span>
              </button>
            )}
          </div>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-4" dir="rtl">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#EA580C]" />
            <span className="text-xs sm:text-sm font-black text-[#0B152B] dark:text-white">
              أذونات الجهاز والجوهرة والتنبيهات
            </span>
          </div>
          <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
            {grantedCount} / {supportedRows.length} مفعّل
          </span>
        </div>
        {bodyContent}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0B152B]/75 backdrop-blur-sm animate-fade-in"
      dir="rtl"
    >
      <div className="relative w-full max-w-2xl bg-[#FAF6EE] dark:bg-stone-900 border border-[#EA580C]/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[93vh]">
        {/* Header — Deep Royal Navy + Sun Orange */}
        <div className="p-5 sm:p-6 bg-gradient-to-l from-[#0B152B] via-[#132240] to-[#0B152B] text-white relative border-b border-[#EA580C]/40">
          <button
            type="button"
            onClick={handleClose}
            className="absolute left-4 top-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="إغلاق النافذة"
            aria-label="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3.5 pl-10">
            <div className="w-12 h-12 rounded-2xl bg-[#EA580C]/20 border border-[#EA580C]/50 flex items-center justify-center shrink-0">
              <BellRing className="w-6 h-6 text-[#FB923C]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-[#EA580C] text-white">
                  {isInitialOnboarding ? 'إعداد أذونات الورشة' : 'مركز الأذونات والإشعارات'}
                </span>
                <span className="text-xs text-amber-200 font-bold">
                  {grantedCount} / {supportedRows.length} مفعّل
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                أذونات التطبيق والتنبيهات في مكان واحد
              </h2>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 mt-2 leading-relaxed">
            تحكّم في كل إذن بسويتش واحد واضح، أو فعّل كل الأذونات بالتتابع خطوة بخطوة بدون أي تشويش.
          </p>
        </div>

        {bodyContent}

        {/* Footer */}
        <div className="p-4 bg-white dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-600 dark:text-stone-400">
            <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>يمكنك تعديل الأذونات والصوت في أي وقت من «الإعدادات والأذونات»</span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-6 py-2.5 rounded-xl bg-[#0B152B] hover:bg-[#162749] text-white font-black text-xs transition cursor-pointer shrink-0"
          >
            دخول إلى الورشة
          </button>
        </div>
      </div>
    </div>
  );
};
