import React, { useState, useEffect } from 'react';
import {
  Mic,
  Bell,
  MapPin,
  Database,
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
  Zap,
  ChevronDown,
  Smartphone,
  BellRing,
} from 'lucide-react';
import {
  checkBrowserPermissions,
  registerServiceWorker,
  requestMicrophonePermission,
  requestNotificationPermission,
  requestGeolocationPermission,
  requestPersistentStorage,
  subscribeToWebPush,
  enableAllWorkshopPermissionsOneTap,
  getSavedWorkshopGeolocation,
  BrowserPermissionsState,
} from '../../lib/pushNotifications';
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
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface PermissionsOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInitialOnboarding?: boolean;
  profile?: UserProfile | null;
}

export const PermissionsOnboardingModal: React.FC<PermissionsOnboardingModalProps> = ({
  isOpen,
  onClose,
  isInitialOnboarding = false,
  profile = null,
}) => {
  const [permissions, setPermissions] = useState<BrowserPermissionsState>({
    notifications: 'unsupported',
    microphone: 'unsupported',
    camera: 'unsupported',
    geolocation: 'unsupported',
    persistentStorage: false,
  });

  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'info' | 'warn'; text: string } | null>(null);
  const [locationDetails, setLocationDetails] = useState<{ lat: number; lng: number } | null>(() => {
    const saved = getSavedWorkshopGeolocation();
    return saved ? { lat: saved.lat, lng: saved.lng } : null;
  });

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [volumeLevel, setVolumeLevel] = useState<NotificationVolumeLevel>(() => getNotificationVolumeLevel());
  const [vibrationOn, setVibrationOn] = useState<boolean>(() => isVibrationEnabled());
  const [showIndividualControls, setShowIndividualControls] = useState<boolean>(false);

  const isIos =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const showTempNotice = (type: 'success' | 'info' | 'warn', text: string, ms = 5000) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, ms);
  };

  const refreshStatuses = async () => {
    const current = await checkBrowserPermissions();
    setPermissions(current);
    const savedGeo = getSavedWorkshopGeolocation();
    if (savedGeo) {
      setLocationDetails({ lat: savedGeo.lat, lng: savedGeo.lng });
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshStatuses();
      setSoundOn(isSoundEnabled());
      setVolumeLevel(getNotificationVolumeLevel());
      setVibrationOn(isVibrationEnabled());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const pushIdentity = {
    workshopId: profile?.workshopId || profile?.id || '',
    email: profile?.email || '',
    isSuperAdmin: profile ? isUserAdmin(profile) : false,
  };

  const handleOneTapExpressActivation = async () => {
    setLoadingKey('express');
    try {
      setSoundEnabled(true);
      setSoundOn(true);
      setVibrationEnabled(true);
      setVibrationOn(true);
      if (volumeLevel === 'soft') {
        setNotificationVolumeLevel('max');
        setVolumeLevel('max');
      }

      const result = await enableAllWorkshopPermissionsOneTap(pushIdentity);
      if (result.coords) {
        setLocationDetails(result.coords);
      }
      await refreshStatuses();
      playSuccessSound();

      if (result.notifications && result.webPush) {
        showTempNotice(
          'success',
          'ممتاز! تم تفعيل إشعارات الخلفية السحابية + الصوت القوي + الاهتزاز' +
            (result.geolocation ? ' + موقع الورشة' : '') +
            ' بضغطة واحدة بنجاح!'
        );
      } else if (result.notifications) {
        showTempNotice(
          'success',
          'تم تفعيل الإشعارات والصوت القوي والاهتزاز بنجاح!'
        );
      } else {
        showTempNotice(
          'warn',
          'المتصفح منع نافذة الإشعارات حالياً — الصوت القوي والاهتزاز داخل التطبيق شغالين، ولو بتستخدم آيفون ثبّت التطبيق على الشاشة الرئيسية أولاً.'
        );
      }
    } catch {
      showTempNotice('warn', 'تم تشغيل الصوت والاهتزاز الداخلي تلقائياً للورشة.');
    } finally {
      setLoadingKey(null);
    }
  };

  const handleVolumeChange = (mode: 'max' | 'normal' | 'soft' | 'mute') => {
    unlockAudioEngine();
    if (mode === 'mute') {
      setSoundEnabled(false);
      setSoundOn(false);
      showTempNotice('info', 'تم كتم أصوات الإشعارات الداخلية (يمكنك إعادة تفعيلها بأي وقت).', 3000);
      return;
    }
    setSoundEnabled(true);
    setSoundOn(true);
    setNotificationVolumeLevel(mode);
    setVolumeLevel(mode);
  };

  const handleToggleVibration = () => {
    const next = !vibrationOn;
    setVibrationEnabled(next);
    setVibrationOn(next);
    if (next) {
      triggerStrongVibration('success');
      showTempNotice('success', 'تم تفعيل الاهتزاز القوي للأوردرات الجديدة!', 2800);
    } else {
      showTempNotice('info', 'تم إيقاف الاهتزاز.', 2500);
    }
  };

  const handleGrantNotification = async () => {
    setLoadingKey('notifications');
    try {
      unlockAudioEngine();
      await registerServiceWorker().catch(() => null);
      const granted = await requestNotificationPermission();
      if (granted) {
        setPermissions((prev) => ({ ...prev, notifications: 'granted' }));
        localStorage.setItem('alshams_notifications_granted', 'true');
        await subscribeToWebPush(pushIdentity).catch(() => false);
        playSuccessSound();
        showTempNotice('success', '✓ تم تفعيل إشعارات الخلفية السحابية بنجاح!');
      } else {
        showTempNotice('warn', 'يرجى السماح بالإشعارات من إعدادات المتصفح أعلى الشاشة (أيقونة القفل).');
      }
    } finally {
      await refreshStatuses();
      setLoadingKey(null);
    }
  };

  const handleGrantMic = async () => {
    setLoadingKey('mic');
    const granted = await requestMicrophonePermission();
    await refreshStatuses();
    setLoadingKey(null);
    if (granted) {
      playSuccessSound();
      showTempNotice('success', 'تم تفعيل الميكروفون للتحدث الصوتي مع صقر وشموسة.');
    }
  };

  const handleGrantLocation = async () => {
    setLoadingKey('location');
    const loc = await requestGeolocationPermission();
    await refreshStatuses();
    setLoadingKey(null);
    if (loc) {
      setLocationDetails(loc);
      playSuccessSound();
      showTempNotice('success', 'تم تحديد وحفظ موقع الورشة الجغرافي بنجاح!');
    } else {
      showTempNotice('warn', 'لم يتمكن المتصفح من قراءة الموقع — تأكد من فتح GPS والسماح للموقع.');
    }
  };

  const handleGrantStorage = async () => {
    setLoadingKey('storage');
    const persisted = await requestPersistentStorage();
    await refreshStatuses();
    setLoadingKey(null);
    if (persisted) {
      playSuccessSound();
      showTempNotice('success', 'تم تأمين التخزين الدائم وحماية مسودات الورشة!');
    } else {
      showTempNotice('info', 'المتصفح يحفظ بياناتك تلقائياً — تثبيت التطبيق على الموبايل يمنحك أعلى حماية للتخزين.');
    }
  };

  const handleClose = () => {
    localStorage.setItem('alshams_permissions_prompted', 'true');
    onClose();
  };

  const isMicGranted = permissions.microphone === 'granted';
  const isNotifGranted =
    permissions.notifications === 'granted' ||
    (typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted');
  const isGeoGranted = permissions.geolocation === 'granted' || !!locationDetails;
  const isStorageGranted = permissions.persistentStorage;

  const activeVolumeKey = !soundOn ? 'mute' : volumeLevel;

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
                  {isInitialOnboarding ? 'تشغيل تنبيهات الورشة' : 'مركز الإشعارات والتطبيق'}
                </span>
                <span className="text-xs text-amber-200 font-bold">عيلة الشمساوية</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                إشعارات الأوردرات الفورية وتثبيت التطبيق
              </h2>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 mt-2 leading-relaxed">
            بضغطة واحدة بس تفعّل إشعارات الخلفية، الصوت القوي، الاهتزاز، والموقع — علشان ولا أوردر يفوتك حتى والموبايل مقفول.
          </p>
        </div>

        {/* Live Notice Banner */}
        {notice && (
          <div
            className={`px-5 py-3 border-b text-xs font-bold flex items-center gap-2 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                : notice.type === 'warn'
                ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
                : 'bg-white border-stone-200 text-stone-800 dark:bg-stone-800 dark:border-stone-700 dark:text-stone-200'
            }`}
          >
            {notice.type === 'warn' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span className="leading-relaxed">{notice.text}</span>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* 1. HERO 1-TAP EXPRESS ACTIVATION */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border-2 border-[#EA580C]/35 p-4 sm:p-5 shadow-sm space-y-3.5">
            <button
              type="button"
              onClick={handleOneTapExpressActivation}
              disabled={loadingKey !== null}
              className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-l from-[#EA580C] to-[#C2410C] hover:from-[#DC4D08] hover:to-[#9A3412] text-white font-black text-sm sm:text-base shadow-lg shadow-orange-600/25 transition flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {loadingKey === 'express' ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Zap className="w-5 h-5 text-amber-200 fill-amber-200" />
              )}
              <span>
                {loadingKey === 'express'
                  ? 'جاري تفعيل التنبيهات والصوت والموقع...'
                  : 'فعّل التنبيهات والصوت والاهتزاز والموقع بضغطة واحدة'}
              </span>
            </button>

            {/* Quick Live Status Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-bold">
              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border ${
                  isNotifGranted
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200'
                }`}
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span>{isNotifGranted ? 'الخلفية مفعّلة ✓' : 'الخلفية تنتظر'}</span>
              </div>

              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border ${
                  soundOn
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-stone-100 border-stone-200 text-stone-700 dark:bg-stone-800 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {!soundOn
                    ? 'الصوت مكتوم'
                    : volumeLevel === 'max'
                    ? 'صوت عالي جداً ✓'
                    : volumeLevel === 'normal'
                    ? 'صوت متوسط ✓'
                    : 'صوت هادئ ✓'}
                </span>
              </div>

              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border ${
                  isGeoGranted
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-stone-100 border-stone-200 text-stone-700 dark:bg-stone-800 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{isGeoGranted ? 'الموقع محدد ✓' : 'الموقع اختياري'}</span>
              </div>

              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border ${
                  isStorageGranted
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-stone-100 border-stone-200 text-stone-700 dark:bg-stone-800 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>{isStorageGranted ? 'الحفظ مؤمّن ✓' : 'حفظ تلقائي'}</span>
              </div>
            </div>
          </div>

          {/* 2. SOUND VOLUME & VIBRATION CONTROLS */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#EA580C]" />
                <h3 className="text-sm font-black text-[#0B152B] dark:text-white">
                  قوة صوت جرس الأوردرات والاهتزاز
                </h3>
              </div>

              <button
                type="button"
                onClick={handleToggleVibration}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto ${
                  vibrationOn
                    ? 'bg-[#0B152B] text-white border-[#0B152B]'
                    : 'bg-stone-100 text-stone-700 border-stone-300 dark:bg-stone-700 dark:text-stone-200'
                }`}
              >
                <Vibrate className="w-3.5 h-3.5" />
                <span>{vibrationOn ? 'الاهتزاز القوي: شغّال ✓' : 'الاهتزاز: متوقف'}</span>
              </button>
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

          {/* 3. STANDALONE MOBILE APP INSTALLATION */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-[#0B152B] text-[#FB923C] shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#0B152B] dark:text-white">
                  تثبيت «الشمساوية» كتطبيق حقيقي على موبايلك
                </h3>
                <p className="text-xs text-stone-700 dark:text-stone-300 mt-1 leading-relaxed">
                  {isStandalone
                    ? 'التطبيق مثبت فعلياً على جهازك — الإشعارات السحابية تصلك في الخلفية وعلى شاشة القفل بصوت النظام والاهتزاز، والتحديثات بتوصلك تلقائياً.'
                    : isIos
                    ? 'على الآيفون (Safari): اضغط زر المشاركة (⬆️) بالأسفل ثم «إضافة إلى الشاشة الرئيسية» ليصبح تطبيقاً مستقلاً تصل له إشعارات الأوردرات في الخلفية.'
                    : 'على أندرويد (Chrome): التثبيت ينزّل التطبيق فعلياً بأيقونة مستقلة وقناة إشعارات خاصة بصوت واهتزاز في الخلفية وتحديثات أوتوماتيك.'}
                </p>
              </div>
            </div>
            <PWAInstallButton variant="card" showWhenInstalled={true} />
          </div>

          {/* 4. COLLAPSIBLE OPTIONAL INDIVIDUAL PERMISSIONS */}
          <div className="rounded-2xl bg-white dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowIndividualControls((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-right hover:bg-stone-50 dark:hover:bg-stone-800 transition cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0B152B] dark:text-amber-300" />
                <span className="text-xs sm:text-sm font-black text-[#0B152B] dark:text-stone-100">
                  تحكم فردي في كل إذن (اختياري)
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-stone-600 dark:text-stone-300 transition-transform ${
                  showIndividualControls ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showIndividualControls && (
              <div className="px-4 pb-4 pt-1 border-t border-stone-100 dark:border-stone-700 divide-y divide-stone-100 dark:divide-stone-700/70">
                {/* Notifications */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Bell className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <div>
                      <p className="text-xs font-black text-[#0B152B] dark:text-white">إشعارات الخلفية السحابية</p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">تنبيهات الأوردرات والمواعيد عند غلق التطبيق</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loadingKey === 'notifications'}
                    onClick={handleGrantNotification}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      isNotifGranted
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                    }`}
                  >
                    {loadingKey === 'notifications' ? '...' : isNotifGranted ? 'مُفعل ✓' : 'تفعيل'}
                  </button>
                </div>

                {/* Geolocation */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <div>
                      <p className="text-xs font-black text-[#0B152B] dark:text-white">موقع الورشة الجغرافي</p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">
                        {locationDetails
                          ? `تم الحفظ (${locationDetails.lat.toFixed(3)}, ${locationDetails.lng.toFixed(3)})`
                          : 'لتحديد نطاق الشحن والتوصيل لعملائك'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loadingKey === 'location'}
                    onClick={handleGrantLocation}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      isGeoGranted
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                    }`}
                  >
                    {loadingKey === 'location' ? '...' : isGeoGranted ? 'تم التحديد ✓' : 'تحديد'}
                  </button>
                </div>

                {/* Persistent Storage */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Database className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <div>
                      <p className="text-xs font-black text-[#0B152B] dark:text-white">تثبيت التخزين الدائم</p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">حماية مسوداتك وجلستك عند انقطاع النت</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isStorageGranted || loadingKey === 'storage'}
                    onClick={handleGrantStorage}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      isStorageGranted
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                    }`}
                  >
                    {loadingKey === 'storage' ? '...' : isStorageGranted ? 'مؤمّن ✓' : 'تثبيت'}
                  </button>
                </div>

                {/* Microphone (Optional for Voice AI) */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Mic className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <div>
                      <p className="text-xs font-black text-[#0B152B] dark:text-white">الميكروفون (اختياري لصقر وشموسة)</p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">للإملاء الصوتي المباشر في الشات</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isMicGranted || loadingKey === 'mic'}
                    onClick={handleGrantMic}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      isMicGranted
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#0B152B] text-white hover:bg-[#162749]'
                    }`}
                  >
                    {loadingKey === 'mic' ? '...' : isMicGranted ? 'مُفعل ✓' : 'تفعيل'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-white dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-600 dark:text-stone-400">
            <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>يمكنك تعديل الصوت والإشعارات في أي وقت</span>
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
