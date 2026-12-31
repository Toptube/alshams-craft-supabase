import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Sparkles,
  Bot,
  ShoppingBag,
  Mail,
  Users,
  UserCheck,
  PackagePlus,
  Building2,
  Settings,
  Home,
  X,
  ShieldCheck,
  Layers,
  BatteryCharging,
} from 'lucide-react';
import {
  ensureUnifiedNativeService,
  getNativePermissionsStatus,
  isAndroidNativeApp,
  NativePermissionsStatus,
  OPEN_KEEP_ALIVE_GUIDE_EVENT,
  requestNativeBatteryExemption,
  requestNativeNotifications,
  requestNativeOverlay,
  setNativeJewelBadge,
  subscribeToNativeJewelEvents,
} from '../../lib/shamsNativeBridge';
import { KeepAliveGuideModal } from './KeepAliveGuideModal';

export type ShamsJewelActionId =
  | 'notifications'
  | 'shamousa'
  | 'falcon'
  | 'store_orders'
  | 'admin_messages'
  | 'family'
  | 'customers'
  | 'quick_product'
  | 'add_workshop'
  | 'account_settings'
  | 'home';

export interface AlShamsJewelProps {
  onAction: (action: ShamsJewelActionId) => void;
  unreadNotificationsCount?: number;
  unreadAdminMessagesCount?: number;
  unreadFamilyMessagesCount?: number;
  isSupplier?: boolean;
  isSuperAdmin?: boolean;
}

interface JewelPosition {
  x: number;
  y: number;
}

const STORAGE_POS_KEY = 'alshams_jewel_pos_v1';
const STORAGE_KEEP_ALIVE_SEEN_KEY = 'alshams_keep_alive_guide_seen_v1';
const JEWEL_SIZE = 62;
const IDLE_TIMEOUT_MS = 4500;

function getViewportSize() {
  if (typeof window === 'undefined') return { w: 390, h: 844 };
  return { w: window.innerWidth, h: window.innerHeight };
}

function clampPosition(pos: JewelPosition): JewelPosition {
  const { w, h } = getViewportSize();
  const minX = 8;
  const maxX = Math.max(minX, w - JEWEL_SIZE - 8);
  const minY = 64;
  const maxY = Math.max(minY, h - JEWEL_SIZE - 16);
  return {
    x: Math.min(Math.max(pos.x, minX), maxX),
    y: Math.min(Math.max(pos.y, minY), maxY),
  };
}

function loadSavedPosition(): JewelPosition {
  const { w, h } = getViewportSize();
  const fallback: JewelPosition = {
    x: Math.max(12, w - JEWEL_SIZE - 14),
    y: Math.max(96, Math.round(h * 0.42)),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_POS_KEY);
    if (!raw) return clampPosition(fallback);
    const parsed = JSON.parse(raw) as Partial<JewelPosition>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && !Number.isNaN(parsed.x) && !Number.isNaN(parsed.y)) {
      return clampPosition({ x: parsed.x, y: parsed.y });
    }
  } catch {
    // ignore corrupted storage
  }
  return clampPosition(fallback);
}

interface RadialActionSpec {
  id: ShamsJewelActionId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  accentClass: string;
  badgeCount?: number;
}

export const AlShamsJewel: React.FC<AlShamsJewelProps> = ({
  onAction,
  unreadNotificationsCount = 0,
  unreadAdminMessagesCount = 0,
  unreadFamilyMessagesCount = 0,
  isSupplier = false,
  isSuperAdmin = false,
}) => {
  const [position, setPosition] = useState<JewelPosition>(() => loadSavedPosition());
  const [isOpen, setIsOpen] = useState(false);
  const [isIdle, setIsIdle] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [iconSrc, setIconSrc] = useState('/falcon_mascot_transparent.png');
  const [nativePerms, setNativePerms] = useState<NativePermissionsStatus | null>(null);
  const [permBusy, setPermBusy] = useState(false);
  const [permBannerDismissed, setPermBannerDismissed] = useState(false);
  const [showKeepAliveGuide, setShowKeepAliveGuide] = useState(false);

  const isNative = useMemo(() => isAndroidNativeApp(), []);
  const hadMissingPermsRef = useRef(false);
  const lastSentNativeBadgeRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startPosX: 0,
    startPosY: 0,
  });

  const resetIdleTimer = useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setIsIdle(true);
    }, IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    resetIdleTimer();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [resetIdleTimer]);

  // Keep clamped on resize / orientation change
  useEffect(() => {
    const onResize = () => {
      setPosition((prev) => clampPosition(prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Native Android bridge: check service on launch/resume, refresh permission state, and open Keep Alive guide once after all 3 permissions
  const refreshNativeStatus = useCallback(async () => {
    if (!isNative) return;
    let status = await getNativePermissionsStatus();
    if (status && !status.serviceRunning) {
      // Check on open/resume: revive unified foreground service silently without asking
      await ensureUnifiedNativeService();
      status = (await getNativePermissionsStatus()) || status;
    }
    setNativePerms(status);

    if (status) {
      const allThreeGranted =
        status.notifications && status.overlay && status.batteryOptimization;
      if (!allThreeGranted) {
        hadMissingPermsRef.current = true;
      } else {
        let alreadySeen = false;
        try {
          alreadySeen = localStorage.getItem(STORAGE_KEEP_ALIVE_SEEN_KEY) === '1';
        } catch {
          alreadySeen = false;
        }
        if (!alreadySeen) {
          try {
            localStorage.setItem(STORAGE_KEEP_ALIVE_SEEN_KEY, '1');
          } catch {
            // ignore
          }
          setShowKeepAliveGuide(true);
        }
      }
    }
  }, [isNative]);

  useEffect(() => {
    if (!isNative) return;
    void refreshNativeStatus();
    const unsub = subscribeToNativeJewelEvents(
      () => {
        setIsIdle(false);
        setIsOpen(true);
      },
      () => {
        void refreshNativeStatus();
      }
    );
    const onFocus = () => {
      void refreshNativeStatus();
    };
    const onOpenKeepAliveGuide = () => {
      setIsOpen(false);
      setShowKeepAliveGuide(true);
      void refreshNativeStatus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener(OPEN_KEEP_ALIVE_GUIDE_EVENT, onOpenKeepAliveGuide);
    return () => {
      unsub();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener(OPEN_KEEP_ALIVE_GUIDE_EVENT, onOpenKeepAliveGuide);
    };
  }, [isNative, refreshNativeStatus]);

  // Escape closes radial menu
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        resetIdleTimer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, resetIdleTimer]);

  const actions: RadialActionSpec[] = useMemo(
    () => [
      {
        id: 'notifications',
        label: 'الإشعارات',
        shortLabel: 'الإشعارات',
        icon: <Bell className="w-4 h-4" />,
        accentClass: 'bg-amber-600 text-white border-amber-300/70',
        badgeCount: unreadNotificationsCount,
      },
      {
        id: 'shamousa',
        label: 'شات شموسة',
        shortLabel: 'شموسة',
        icon: <Sparkles className="w-4 h-4" />,
        accentClass: 'bg-orange-600 text-white border-orange-300/70',
      },
      {
        id: 'falcon',
        label: 'شات صقر',
        shortLabel: 'صقر AI',
        icon: <Bot className="w-4 h-4" />,
        accentClass: 'bg-sky-700 text-white border-sky-300/70',
      },
      {
        id: 'store_orders',
        label: isSupplier ? 'طلبات المورد' : 'طلبات المتجر',
        shortLabel: 'الطلبات',
        icon: <ShoppingBag className="w-4 h-4" />,
        accentClass: 'bg-emerald-700 text-white border-emerald-300/70',
      },
      {
        id: 'admin_messages',
        label: 'رسايل السوبر أدمن',
        shortLabel: 'الأدمن',
        icon: <Mail className="w-4 h-4" />,
        accentClass: 'bg-rose-700 text-white border-rose-300/70',
        badgeCount: unreadAdminMessagesCount,
      },
      {
        id: 'family',
        label: 'عيلة الشمساوية',
        shortLabel: 'العيلة',
        icon: <Users className="w-4 h-4" />,
        accentClass: 'bg-teal-700 text-white border-teal-300/70',
        badgeCount: unreadFamilyMessagesCount,
      },
      {
        id: 'customers',
        label: 'عملائي',
        shortLabel: 'عملائي',
        icon: <UserCheck className="w-4 h-4" />,
        accentClass: 'bg-indigo-700 text-white border-indigo-300/70',
      },
      {
        id: 'quick_product',
        label: 'إضافة منتج سريع',
        shortLabel: 'منتج سريع',
        icon: <PackagePlus className="w-4 h-4" />,
        accentClass: 'bg-[#C2410C] text-white border-amber-300/70',
      },
      {
        id: 'add_workshop',
        label: isSuperAdmin ? 'إضافة ورشة' : 'إضافة ورشة / حرفة',
        shortLabel: 'ورشة',
        icon: <Building2 className="w-4 h-4" />,
        accentClass: 'bg-cyan-700 text-white border-cyan-300/70',
      },
      {
        id: 'account_settings',
        label: 'إعدادات حسابي',
        shortLabel: 'حسابي',
        icon: <Settings className="w-4 h-4" />,
        accentClass: 'bg-slate-700 text-white border-slate-300/70',
      },
      {
        id: 'home',
        label: 'الهوم',
        shortLabel: 'الهوم',
        icon: <Home className="w-4 h-4" />,
        accentClass: 'bg-[#0B2C2D] text-[#FBBF24] border-[#FBBF24]/70',
      },
    ],
    [isSupplier, isSuperAdmin, unreadNotificationsCount, unreadAdminMessagesCount, unreadFamilyMessagesCount]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    resetIdleTimer();
    dragStateRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: position.x,
      startPosY: position.y,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startClientX;
    const dy = e.clientY - st.startClientY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      st.moved = true;
    }
    if (st.moved) {
      const next = clampPosition({ x: st.startPosX + dx, y: st.startPosY + dy });
      setPosition(next);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (st.moved) {
      const finalPos = clampPosition({
        x: st.startPosX + (e.clientX - st.startClientX),
        y: st.startPosY + (e.clientY - st.startClientY),
      });
      setPosition(finalPos);
      try {
        localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(finalPos));
      } catch {
        // ignore
      }
      resetIdleTimer();
    } else {
      setIsOpen((prev) => {
        const next = !prev;
        if (!next) resetIdleTimer();
        else setIsIdle(false);
        return next;
      });
    }
  };

  const handleActionSelect = (id: ShamsJewelActionId) => {
    setIsOpen(false);
    resetIdleTimer();
    onAction(id);
  };

  // Determine next single staged runtime permission (ONLY on Android Native, strictly 1 -> 2 -> 3 one at a time!)
  const nextStagedPermission = useMemo(() => {
    if (!isNative || !nativePerms) return null;
    if (!nativePerms.notifications) {
      return {
        key: 'notifications' as const,
        stepLabel: 'خطوة ١ من ٣',
        title: 'تفعيل الإشعارات',
        desc: 'اسمح بالإشعارات عشان توصلك الطلبات والرسائل ويفضل إشعار الشمساوية الدائم ظاهر.',
        cta: 'تفعيل الإشعارات',
        icon: <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />,
      };
    }
    if (!nativePerms.overlay) {
      return {
        key: 'overlay' as const,
        stepLabel: 'خطوة ٢ من ٣',
        title: 'الظهور فوق التطبيقات (للجوهرة)',
        desc: 'اسمح بالظهور فوق التطبيقات عشان جوهرة الشمساوية تفضل عايمة معاك في أي مكان.',
        cta: 'تفعيل الجوهرة',
        icon: <Layers className="w-4 h-4 text-amber-400 shrink-0" />,
      };
    }
    if (!nativePerms.batteryOptimization) {
      return {
        key: 'battery' as const,
        stepLabel: 'خطوة ٣ من ٣',
        title: 'استثناء من توفير البطارية',
        desc: 'استثنِ الشمساوية من توفير البطارية عشان النظام ما يقفلش الجوهرة بعد ساعات.',
        cta: 'استثناء البطارية',
        icon: <BatteryCharging className="w-4 h-4 text-amber-400 shrink-0" />,
      };
    }
    return null;
  }, [isNative, nativePerms]);

  const handleRequestNextPermission = async () => {
    if (!nextStagedPermission || permBusy) return;
    setPermBusy(true);
    try {
      if (nextStagedPermission.key === 'notifications') {
        const granted = await requestNativeNotifications();
        if (granted) await ensureUnifiedNativeService();
      } else if (nextStagedPermission.key === 'overlay') {
        await requestNativeOverlay();
      } else if (nextStagedPermission.key === 'battery') {
        await requestNativeBatteryExemption();
      }
      await refreshNativeStatus();
    } finally {
      setPermBusy(false);
    }
  };

  // Compute safe radial center when expanded so all 11 icons always fit cleanly on any screen
  const { w: vpW, h: vpH } = getViewportSize();
  const radius = vpW < 420 ? 118 : 134;
  const safeMargin = radius + 44;
  const radialCenterX = Math.min(Math.max(position.x + JEWEL_SIZE / 2, safeMargin), Math.max(safeMargin, vpW - safeMargin));
  const radialCenterY = Math.min(
    Math.max(position.y + JEWEL_SIZE / 2, safeMargin + 20),
    Math.max(safeMargin + 20, vpH - safeMargin - (nextStagedPermission ? 86 : 16))
  );

  const totalBadge =
    unreadNotificationsCount + unreadAdminMessagesCount + unreadFamilyMessagesCount;

  // Sync unread badge count to the Android system-wide floating overlay Jewel (strictly when overlay is enabled)
  const isNativeOverlayVisible = Boolean(
    isNative && nativePerms?.overlay && nativePerms?.overlayEnabled !== false
  );

  useEffect(() => {
    if (!isNativeOverlayVisible) {
      lastSentNativeBadgeRef.current = null;
      return;
    }
    if (lastSentNativeBadgeRef.current === totalBadge) return;
    lastSentNativeBadgeRef.current = totalBadge;
    void setNativeJewelBadge(totalBadge);
  }, [isNativeOverlayVisible, totalBadge]);

  return (
    <>
      {/* Radial Backdrop when open */}
      {isOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-[#061518]/55 backdrop-blur-[3px] transition-opacity"
          onClick={() => {
            setIsOpen(false);
            resetIdleTimer();
          }}
        >
          {/* Radial 11-Action Ring centered smoothly around the Jewel */}
          <div
            className="fixed pointer-events-none"
            style={{
              left: `${radialCenterX}px`,
              top: `${radialCenterY}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {actions.map((item, idx) => {
              const angleDeg = -90 + (360 / actions.length) * idx;
              const angleRad = (angleDeg * Math.PI) / 180;
              const ix = Math.cos(angleRad) * radius;
              const iy = Math.sin(angleRad) * radius;

              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => handleActionSelect(item.id)}
                  style={{
                    transform: `translate(${ix}px, ${iy}px) translate(-50%, -50%)`,
                  }}
                  className="pointer-events-auto absolute left-0 top-0 group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
                >
                  <span
                    className={`relative w-11 h-11 rounded-full border shadow-xl flex items-center justify-center transition-transform duration-150 group-hover:scale-110 active:scale-95 ${item.accentClass}`}
                  >
                    {item.icon}
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center border border-white">
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    )}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#0B2C2D]/95 text-[#F7F3EA] text-[10px] font-black whitespace-nowrap shadow border border-[#FBBF24]/30">
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}

            {/* Center Close Hub */}
            <button
              type="button"
              aria-label="إغلاق جوهرة الشمساوية"
              onClick={() => {
                setIsOpen(false);
                resetIdleTimer();
              }}
              style={{ transform: 'translate(-50%, -50%)' }}
              className="pointer-events-auto absolute left-0 top-0 w-[68px] h-[68px] rounded-full bg-[#0B2C2D]/95 border-2 border-[#FBBF24] shadow-2xl flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
            >
              <svg
                viewBox="0 0 64 64"
                className="absolute inset-0 w-full h-full animate-[spin_18s_linear_infinite] pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="32" cy="32" r="26" fill="none" stroke="#FBBF24" strokeWidth="2.2" strokeDasharray="6 4" />
              </svg>
              <img
                src={iconSrc}
                onError={() => setIconSrc('/alshams_falcon_emblem.png')}
                alt="جوهرة الشمساوية"
                className="w-11 h-11 object-contain drop-shadow"
              />
              <span className="absolute -bottom-2 bg-[#0B2C2D] text-[#FBBF24] rounded-full p-0.5 border border-[#FBBF24]/60 shadow">
                <X className="w-3 h-3" />
              </span>
            </button>
          </div>

          {/* Staged Contextual Android Native Permission Card (One step at a time, ONLY on Android APK) */}
          {nextStagedPermission ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[92vw] max-w-md rounded-2xl bg-[#0B2C2D] border border-[#FBBF24]/50 text-[#F7F3EA] p-3.5 shadow-2xl flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 p-1.5 rounded-xl bg-[#FBBF24]/15 border border-[#FBBF24]/30">
                  {nextStagedPermission.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#FBBF24]/20 text-[#FBBF24]">
                      {nextStagedPermission.stepLabel}
                    </span>
                    <span className="text-xs font-black text-[#FBBF24] truncate">{nextStagedPermission.title}</span>
                  </div>
                  <div className="text-[11px] text-[#E2E8F0] leading-snug mt-0.5">{nextStagedPermission.desc}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={permBusy}
                onClick={handleRequestNextPermission}
                className="shrink-0 px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black cursor-pointer disabled:opacity-60"
              >
                {permBusy ? '...' : nextStagedPermission.cta}
              </button>
            </div>
          ) : isNative ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed bottom-4 left-1/2 -translate-x-1/2"
            >
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowKeepAliveGuide(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0B2C2D]/95 border border-[#FBBF24]/50 text-[#FBBF24] text-xs font-black shadow-xl flex items-center gap-1.5 cursor-pointer hover:bg-[#113D3F]"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>خلّي الشمساوية شغالة</span>
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* Non-blocking single-step Android permission card (1 -> 2 -> 3 one at a time) */}
      {isNative && !isOpen && !showKeepAliveGuide && nextStagedPermission && !permBannerDismissed && (
        <div
          dir="rtl"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[124] w-[92vw] max-w-md rounded-2xl bg-[#0B2C2D]/95 backdrop-blur border border-[#FBBF24]/55 text-[#F7F3EA] p-3 shadow-2xl flex items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2 min-w-0">
            <div className="mt-0.5 p-1.5 rounded-xl bg-[#FBBF24]/15 border border-[#FBBF24]/30 shrink-0">
              {nextStagedPermission.icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#FBBF24]/20 text-[#FBBF24]">
                  {nextStagedPermission.stepLabel}
                </span>
                <span className="text-xs font-black text-[#FBBF24]">{nextStagedPermission.title}</span>
              </div>
              <div className="text-[11px] text-[#E2E8F0] leading-snug mt-0.5">{nextStagedPermission.desc}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={permBusy}
              onClick={handleRequestNextPermission}
              className="px-2.5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {permBusy ? '...' : nextStagedPermission.cta}
            </button>
            <button
              type="button"
              aria-label="لاحقاً"
              onClick={() => setPermBannerDismissed(true)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#CBD5E1] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* One-time (and always reachable from Settings) OEM Keep-Alive Guide Modal */}
      {isNative && (
        <KeepAliveGuideModal
          isOpen={showKeepAliveGuide}
          manufacturer={nativePerms?.manufacturer}
          onClose={() => {
            try {
              localStorage.setItem(STORAGE_KEEP_ALIVE_SEEN_KEY, '1');
            } catch {
              // ignore
            }
            setShowKeepAliveGuide(false);
          }}
        />
      )}

      {/* Draggable Floating Jewel Orb (Single Unified Component across Web + Android App) */}
      {!isOpen && (
        <button
          type="button"
          aria-label="جوهرة الشمساوية"
          title="جوهرة الشمساوية — اسحب للتحريك أو اضغط للوصول السريع"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onMouseEnter={resetIdleTimer}
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
            width: `${JEWEL_SIZE}px`,
            height: `${JEWEL_SIZE}px`,
            touchAction: 'none',
          }}
          className={`fixed z-[125] rounded-full flex items-center justify-center select-none focus:outline-none ${
            isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab'
          }`}
        >
          {/* Icon + Gear Ring dim in idle mode while notification badge remains legible */}
          <span
            className={`relative w-full h-full flex items-center justify-center transition-opacity duration-500 ${
              isIdle && !isDragging ? 'opacity-[0.28]' : 'opacity-100'
            }`}
          >
            {/* Slowly Rotating Precision Gear Ring */}
            <svg
              viewBox="0 0 64 64"
              className="absolute inset-0 w-full h-full animate-[spin_18s_linear_infinite] drop-shadow-[0_2px_6px_rgba(251,191,36,0.45)] pointer-events-none"
              aria-hidden="true"
            >
              <circle cx="32" cy="32" r="24" fill="none" stroke="#FBBF24" strokeWidth="2.2" />
              <g fill="#FBBF24">
                {Array.from({ length: 12 }).map((_, i) => (
                  <rect
                    key={i}
                    x="29.8"
                    y="1.5"
                    width="4.4"
                    height="6"
                    rx="1.2"
                    transform={`rotate(${i * 30} 32 32)`}
                  />
                ))}
              </g>
            </svg>

            {/* Transparent Falcon Mascot Center */}
            <span className="relative w-[44px] h-[44px] rounded-full bg-[#0B2C2D]/75 backdrop-blur-sm border border-[#FBBF24]/50 shadow-lg flex items-center justify-center overflow-hidden">
              <img
                src={iconSrc}
                onError={() => setIconSrc('/alshams_falcon_emblem.png')}
                alt="صقر الشمساوية"
                draggable={false}
                className="w-9 h-9 object-contain pointer-events-none select-none"
              />
            </span>
          </span>

          {/* Unread counter badge (stays legible even during idle mode) */}
          {totalBadge > 0 && (
            <span
              className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border border-white shadow pointer-events-none transition-opacity duration-500 ${
                isIdle && !isDragging ? 'opacity-90' : 'opacity-100'
              }`}
            >
              {totalBadge > 99 ? '٩٩+' : totalBadge}
            </span>
          )}
        </button>
      )}
    </>
  );
};

export default AlShamsJewel;
