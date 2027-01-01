import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ShoppingBag,
  Mail,
  Users,
  UserCheck,
  PackagePlus,
  Building2,
  User,
  X,
} from 'lucide-react';
import {
  ensureUnifiedNativeService,
  getNativePermissionsStatus,
  isAndroidNativeApp,
  JewelNotificationSummary,
  NativePermissionsStatus,
  OPEN_KEEP_ALIVE_GUIDE_EVENT,
  setNativeJewelBadge,
  setNativeJewelSummary,
  setNativeJewelVisibilityMode,
  subscribeToNativeJewelEvents,
} from '../../lib/shamsNativeBridge';
import {
  getJewelVisibilityPrefs,
  JEWEL_VISIBILITY_CHANGED_EVENT,
  JewelVisibilityPrefs,
  setJewelVisibilityPrefs,
} from '../../lib/jewelVisibilityPrefs';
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

const VALID_JEWEL_ACTIONS = new Set<ShamsJewelActionId>([
  'notifications',
  'shamousa',
  'falcon',
  'store_orders',
  'admin_messages',
  'family',
  'customers',
  'quick_product',
  'add_workshop',
  'account_settings',
  'home',
]);

export interface AlShamsJewelProps {
  onAction: (action: ShamsJewelActionId) => void;
  unreadNotificationsCount?: number;
  unreadAdminMessagesCount?: number;
  unreadFamilyMessagesCount?: number;
  notificationSummary?: JewelNotificationSummary;
  isSupplier?: boolean;
  isSuperAdmin?: boolean;
  userAvatarUrl?: string;
  brandLogoUrl?: string;
  artistName?: string;
}

interface JewelPosition {
  x: number;
  y: number;
}

const STORAGE_POS_KEY = 'alshams_jewel_pos_v1';
const JEWEL_SIZE = 62;
const IDLE_TIMEOUT_MS = 4500;
const DRAG_THRESHOLD_PX = 18;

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
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      !Number.isNaN(parsed.x) &&
      !Number.isNaN(parsed.y)
    ) {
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
  notificationSummary,
  isSupplier = false,
  isSuperAdmin = false,
  userAvatarUrl,
  brandLogoUrl,
  artistName,
}) => {
  const [position, setPosition] = useState<JewelPosition>(() => loadSavedPosition());
  const [isOpen, setIsOpen] = useState(false);
  const [isIdle, setIsIdle] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isOverDismissZone, setIsOverDismissZone] = useState(false);
  const [showDismissUndo, setShowDismissUndo] = useState(false);
  const [shakeRestoredToast, setShakeRestoredToast] = useState(false);
  const [iconSrc, setIconSrc] = useState('/jewel_falcon_icon.png');
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [brandLogoLoadFailed, setBrandLogoLoadFailed] = useState(false);
  const [visibilityPrefs, setVisibilityPrefs] = useState<JewelVisibilityPrefs>(() =>
    getJewelVisibilityPrefs()
  );
  const [nativePerms, setNativePerms] = useState<NativePermissionsStatus | null>(null);
  const [showKeepAliveGuide, setShowKeepAliveGuide] = useState(false);

  const isNative = useMemo(() => isAndroidNativeApp(), []);
  const lastSentNativeSummaryKeyRef = useRef<string>('');
  const idleTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const shakeToastTimerRef = useRef<number | null>(null);
  const openedAtRef = useRef<number>(0);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [userAvatarUrl]);

  useEffect(() => {
    setBrandLogoLoadFailed(false);
  }, [brandLogoUrl]);

  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    lastToggleTs: number;
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startPosX: 0,
    startPosY: 0,
    lastToggleTs: 0,
  });

  const handleIconError = useCallback(() => {
    setIconSrc((prev) => {
      if (prev === '/jewel_falcon_icon.png') return '/falcon_mascot_transparent.png';
      return '/alshams_falcon_emblem.png';
    });
  }, []);

  // Listen to visibility preference toggles from the single unified Permissions modal
  useEffect(() => {
    const syncPrefs = (e?: Event) => {
      const detail = (e as CustomEvent<JewelVisibilityPrefs> | undefined)?.detail;
      const next = detail || getJewelVisibilityPrefs();
      setVisibilityPrefs(next);
      if (!next.showInsideApp) {
        setIsOpen(false);
      }
      if (isNative) {
        void setNativeJewelVisibilityMode(next);
      }
    };
    window.addEventListener(JEWEL_VISIBILITY_CHANGED_EVENT, syncPrefs);
    if (isNative) {
      void setNativeJewelVisibilityMode(getJewelVisibilityPrefs());
    }
    return () => {
      window.removeEventListener(JEWEL_VISIBILITY_CHANGED_EVENT, syncPrefs);
    };
  }, [isNative]);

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
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, [resetIdleTimer]);

  const isPointNearDismissZone = useCallback((jewelX: number, jewelY: number) => {
    const { w, h } = getViewportSize();
    const jewelCenterX = jewelX + JEWEL_SIZE / 2;
    const jewelCenterY = jewelY + JEWEL_SIZE / 2;
    const targetX = w / 2;
    const targetY = h - 58;
    return Math.hypot(jewelCenterX - targetX, jewelCenterY - targetY) <= 74;
  }, []);

  const triggerDismissJewel = useCallback(() => {
    setIsDragging(false);
    setIsOverDismissZone(false);
    setIsOpen(false);
    const next = setJewelVisibilityPrefs({ showInsideApp: false });
    setVisibilityPrefs(next);
    if (isNative) {
      void setNativeJewelVisibilityMode(next);
    }
    setShowDismissUndo(true);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setShowDismissUndo(false);
    }, 5200);
  }, [isNative]);

  const handleUndoDismiss = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setShowDismissUndo(false);
    const next = setJewelVisibilityPrefs({ showInsideApp: true, showOutsideApp: true });
    setVisibilityPrefs(next);
    if (isNative) {
      void setNativeJewelVisibilityMode(next);
    }
    resetIdleTimer();
  }, [isNative, resetIdleTimer]);

  // Calibrated Shake-to-Restore on mobile devices when the user hid the Jewel via drag-to-X
  useEffect(() => {
    if (visibilityPrefs.showInsideApp || typeof window === 'undefined') return;
    let firstPeakTs = 0;
    let lastTriggerTs = 0;
    const onDeviceMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity || ev.acceleration;
      if (!acc) return;
      const ax = acc.x ?? 0;
      const ay = acc.y ?? 0;
      const az = acc.z ?? 0;
      const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
      // Require 2 firm shake spikes (> 23 m/s²) within 850ms so normal handling never misfires
      if (magnitude > 23) {
        const now = Date.now();
        if (now - lastTriggerTs < 2500) return;
        if (firstPeakTs > 0 && now - firstPeakTs >= 120 && now - firstPeakTs <= 850) {
          firstPeakTs = 0;
          lastTriggerTs = now;
          const next = setJewelVisibilityPrefs({ showInsideApp: true, showOutsideApp: true });
          setVisibilityPrefs(next);
          if (isNative) {
            void setNativeJewelVisibilityMode(next);
          }
          setShowDismissUndo(false);
          setShakeRestoredToast(true);
          if (shakeToastTimerRef.current !== null) {
            window.clearTimeout(shakeToastTimerRef.current);
          }
          shakeToastTimerRef.current = window.setTimeout(() => {
            setShakeRestoredToast(false);
          }, 3200);
          resetIdleTimer();
        } else if (firstPeakTs === 0 || now - firstPeakTs > 850) {
          firstPeakTs = now;
        }
      }
    };
    window.addEventListener('devicemotion', onDeviceMotion);
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion);
      if (shakeToastTimerRef.current !== null) {
        window.clearTimeout(shakeToastTimerRef.current);
      }
    };
  }, [visibilityPrefs.showInsideApp, isNative, resetIdleTimer]);

  // Keep clamped on resize / orientation change
  useEffect(() => {
    const onResize = () => {
      setPosition((prev) => clampPosition(prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Silently keep native foreground service alive & read status (NO scattered permission prompts here!)
  const refreshNativeStatus = useCallback(async () => {
    if (!isNative) return;
    let status = await getNativePermissionsStatus();
    if (status && !status.serviceRunning) {
      await ensureUnifiedNativeService();
      status = (await getNativePermissionsStatus()) || status;
    }
    setNativePerms(status);
  }, [isNative]);

  useEffect(() => {
    if (!isNative) return;
    void refreshNativeStatus();
    const unsub = subscribeToNativeJewelEvents(
      (targetAction) => {
        if (targetAction && VALID_JEWEL_ACTIONS.has(targetAction as ShamsJewelActionId)) {
          setIsOpen(false);
          onActionRef.current(targetAction as ShamsJewelActionId);
          return;
        }
        if (getJewelVisibilityPrefs().showInsideApp) {
          setIsIdle(false);
          setIsOpen(true);
        }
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

  const effectiveSummary: JewelNotificationSummary = useMemo(() => {
    if (notificationSummary) return notificationSummary;
    const total =
      unreadNotificationsCount + unreadAdminMessagesCount + unreadFamilyMessagesCount;
    return {
      total,
      privateStore: 0,
      publicMarket: 0,
      adminMessages: unreadAdminMessagesCount,
      familyMessages: unreadFamilyMessagesCount,
      general: unreadNotificationsCount,
      latestTitle: '',
      latestBody: '',
      latestCategory: 'general',
    };
  }, [
    notificationSummary,
    unreadNotificationsCount,
    unreadAdminMessagesCount,
    unreadFamilyMessagesCount,
  ]);

  const resolvedAvatarUrl =
    !avatarLoadFailed && (userAvatarUrl || brandLogoUrl)
      ? userAvatarUrl || brandLogoUrl
      : '';
  const resolvedHomeLogoUrl =
    !brandLogoLoadFailed && brandLogoUrl ? brandLogoUrl : '/alshams_falcon_emblem.png';

  const actions: RadialActionSpec[] = useMemo(
    () => [
      {
        id: 'notifications',
        label: 'الإشعارات',
        shortLabel: 'الإشعارات',
        icon: <Bell className="w-4 h-4" />,
        accentClass: 'bg-amber-600 text-white border-amber-300/70',
        badgeCount: effectiveSummary.general + effectiveSummary.publicMarket,
      },
      {
        id: 'shamousa',
        label: 'شات شموسة',
        shortLabel: 'شموسة',
        icon: (
          <img
            src="/shamousa_mascot_transparent.png"
            alt="شموسة"
            draggable={false}
            className="w-8 h-8 object-contain pointer-events-none select-none"
          />
        ),
        accentClass: 'bg-[#FFFBEB] text-amber-900 border-amber-400/90 overflow-hidden',
      },
      {
        id: 'falcon',
        label: 'شات صقر',
        shortLabel: 'صقر',
        icon: (
          <img
            src="/falcon_mascot_transparent.png"
            alt="صقر"
            draggable={false}
            className="w-8 h-8 object-contain pointer-events-none select-none"
          />
        ),
        accentClass: 'bg-[#0B2C2D] text-white border-sky-400/90 overflow-hidden',
      },
      {
        id: 'store_orders',
        label: isSupplier ? 'طلبات المورد' : 'طلبات المتجر',
        shortLabel: 'الطلبات',
        icon: <ShoppingBag className="w-4 h-4" />,
        accentClass: 'bg-emerald-700 text-white border-emerald-300/70',
        badgeCount: effectiveSummary.privateStore,
      },
      {
        id: 'admin_messages',
        label: 'رسايل السوبر أدمن',
        shortLabel: 'الأدمن',
        icon: <Mail className="w-4 h-4" />,
        accentClass: 'bg-rose-700 text-white border-rose-300/70',
        badgeCount: effectiveSummary.adminMessages,
      },
      {
        id: 'family',
        label: 'عيلة الشمساوية',
        shortLabel: 'العيلة',
        icon: <Users className="w-4 h-4" />,
        accentClass: 'bg-teal-700 text-white border-teal-300/70',
        badgeCount: effectiveSummary.familyMessages,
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
        label: 'صفحتي الشخصية',
        shortLabel: 'صفحتي الشخصية',
        icon: resolvedAvatarUrl ? (
          <img
            src={resolvedAvatarUrl}
            alt={artistName || 'صفحتي الشخصية'}
            onError={() => setAvatarLoadFailed(true)}
            draggable={false}
            className="w-full h-full object-cover rounded-full pointer-events-none select-none"
          />
        ) : (
          <User className="w-4 h-4" />
        ),
        accentClass: 'bg-slate-800 text-white border-amber-300/80 overflow-hidden',
      },
      {
        id: 'home',
        label: 'الهوم',
        shortLabel: 'الهوم',
        icon: (
          <img
            src={resolvedHomeLogoUrl}
            alt="الهوم"
            onError={() => setBrandLogoLoadFailed(true)}
            draggable={false}
            className="w-8 h-8 object-contain rounded-full pointer-events-none select-none"
          />
        ),
        accentClass: 'bg-[#0B2C2D] text-[#FBBF24] border-[#FBBF24]/80 overflow-hidden',
      },
    ],
    [isSupplier, isSuperAdmin, effectiveSummary, resolvedAvatarUrl, resolvedHomeLogoUrl, artistName]
  );

  const toggleMenuOnce = useCallback(() => {
    const now = Date.now();
    if (now - dragStateRef.current.lastToggleTs < 280) return;
    dragStateRef.current.lastToggleTs = now;
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        openedAtRef.current = now;
        setIsIdle(false);
      } else {
        resetIdleTimer();
      }
      return next;
    });
  }, [resetIdleTimer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    resetIdleTimer();
    dragStateRef.current = {
      ...dragStateRef.current,
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: position.x,
      startPosY: position.y,
    };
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
    if (!st.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      st.moved = true;
      setIsDragging(true);
    }
    if (st.moved) {
      const next = clampPosition({ x: st.startPosX + dx, y: st.startPosY + dy });
      setPosition(next);
      setIsOverDismissZone(isPointNearDismissZone(next.x, next.y));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
    setIsOverDismissZone(false);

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
      if (isPointNearDismissZone(finalPos.x, finalPos.y)) {
        triggerDismissJewel();
        return;
      }
      setPosition(finalPos);
      try {
        localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(finalPos));
      } catch {
        // ignore
      }
      resetIdleTimer();
    } else {
      // Instant single-tap open — suppress browser's synthetic follow-up click so it never ghost-clicks a radial button!
      e.preventDefault();
      e.stopPropagation();
      toggleMenuOnce();
    }
  };

  const handlePointerCancel = () => {
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
    setIsOverDismissZone(false);
    resetIdleTimer();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Only handle keyboard activation (detail === 0); pointer/touch taps are handled cleanly in pointerup
    if (e.detail === 0 && !dragStateRef.current.moved) {
      toggleMenuOnce();
    }
  };

  const handleActionSelect = (id: ShamsJewelActionId) => {
    // Guard against ghost clicks arriving right after single-tap opens the radial ring
    if (Date.now() - openedAtRef.current < 380) return;
    setIsOpen(false);
    resetIdleTimer();
    onAction(id);
  };

  // Compute safe radial center when expanded so all 11 icons & stretched labels always fit cleanly on any screen
  const { w: vpW, h: vpH } = getViewportSize();
  const radius = vpW < 420 ? 116 : 134;
  const safeMargin = radius + 58;
  const radialCenterX = Math.min(
    Math.max(position.x + JEWEL_SIZE / 2, safeMargin),
    Math.max(safeMargin, vpW - safeMargin)
  );
  const radialCenterY = Math.min(
    Math.max(position.y + JEWEL_SIZE / 2, safeMargin + 16),
    Math.max(safeMargin + 16, vpH - safeMargin - 16)
  );

  const totalBadge = effectiveSummary.total;

  // Sync full categorized summary + badge count to Android native floating overlay (even when hidden inside app!)
  const isNativeOverlayAllowed = Boolean(
    isNative && nativePerms?.overlay && visibilityPrefs.showOutsideApp
  );

  useEffect(() => {
    if (!isNativeOverlayAllowed) {
      lastSentNativeSummaryKeyRef.current = '';
      return;
    }
    const key = JSON.stringify(effectiveSummary);
    if (lastSentNativeSummaryKeyRef.current === key) return;
    lastSentNativeSummaryKeyRef.current = key;
    void setNativeJewelSummary(effectiveSummary);
    void setNativeJewelBadge(effectiveSummary.total);
  }, [isNativeOverlayAllowed, effectiveSummary]);

  // Ultra-slim Edge-peek tucking on Web / In-App Jewel when idle (like Android Accessibility Assistant tab: ~18% sliver visible)
  const isTuckedToEdge = isIdle && !isDragging && !isOpen;
  const isNearLeftEdge = position.x + JEWEL_SIZE / 2 < vpW / 2;
  const displayX = isTuckedToEdge
    ? isNearLeftEdge
      ? -Math.round(JEWEL_SIZE * 0.82)
      : vpW - Math.round(JEWEL_SIZE * 0.18)
    : position.x;

  // Keep unread badge anchored on the visible inner side when tucked to either screen edge
  const badgeSideClass = isTuckedToEdge
    ? isNearLeftEdge
      ? '-top-1 -right-1.5'
      : '-top-1 -left-1.5'
    : '-top-0.5 -right-0.5';

  // If user turned OFF "إظهار جوهرة الشمساوية داخل التطبيق", keep KeepAliveGuideModal + dismiss undo toast reachable
  if (!visibilityPrefs.showInsideApp) {
    return (
      <>
        {isNative && (
          <KeepAliveGuideModal
            isOpen={showKeepAliveGuide}
            manufacturer={nativePerms?.manufacturer}
            onClose={() => setShowKeepAliveGuide(false)}
          />
        )}
        {showDismissUndo && (
          <div
            dir="rtl"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[140] flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#0B2C2D]/95 text-[#F7F3EA] border border-[#FBBF24]/45 shadow-2xl backdrop-blur-md text-xs font-bold max-w-[92vw]"
          >
            <span>تم إخفاء الجوهرة — يمكنك إعادتها من الإعدادات والأذونات</span>
            <button
              type="button"
              onClick={handleUndoDismiss}
              className="px-2.5 py-1 rounded-lg bg-[#FBBF24] text-[#0B2C2D] font-black hover:bg-[#F59E0B] transition-colors shrink-0 cursor-pointer"
            >
              تراجع
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {/* Radial Backdrop when open */}
      {isOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-[#061518]/55 backdrop-blur-[3px] transition-opacity"
          onClick={() => {
            if (Date.now() - openedAtRef.current < 380) return;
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
                  <span className="px-2 py-0.5 rounded-md bg-[#0B2C2D]/95 text-[#F7F3EA] text-[10px] font-black whitespace-nowrap w-max max-w-none shadow border border-[#FBBF24]/30">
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
                if (Date.now() - openedAtRef.current < 380) return;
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
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="#FBBF24"
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                />
              </svg>
              <img
                src={iconSrc}
                onError={handleIconError}
                alt="جوهرة الشمساوية"
                className="w-11 h-11 object-contain drop-shadow"
              />
              <span className="absolute -bottom-2 bg-[#0B2C2D] text-[#FBBF24] rounded-full p-0.5 border border-[#FBBF24]/60 shadow">
                <X className="w-3 h-3" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* OEM Keep-Alive Guide Modal (ONLY opened explicitly from Settings, never auto-popup!) */}
      {isNative && (
        <KeepAliveGuideModal
          isOpen={showKeepAliveGuide}
          manufacturer={nativePerms?.manufacturer}
          onClose={() => setShowKeepAliveGuide(false)}
        />
      )}

      {/* Brief confirmation toast when restored via Shake-to-Restore */}
      {shakeRestoredToast && (
        <div
          dir="rtl"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-2xl bg-[#0B2C2D]/95 text-[#FBBF24] border border-[#FBBF24]/50 shadow-2xl text-xs font-black"
        >
          تم إرجاع جوهرة الشمساوية بهزّ الهاتف ✨
        </div>
      )}

      {/* Bottom-Center Drag-to-X Dismiss Target (appears smoothly while dragging the Jewel) */}
      {isDragging && !isOpen && (
        <div
          dir="rtl"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[122] pointer-events-none flex flex-col items-center gap-1.5 transition-all duration-150"
        >
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center border-2 shadow-2xl backdrop-blur-md transition-all duration-150 ${
              isOverDismissZone
                ? 'bg-rose-600 border-white text-white scale-125 shadow-[0_0_28px_rgba(225,29,72,0.75)]'
                : 'bg-[#0B2C2D]/85 border-white/60 text-white/95 scale-100'
            }`}
          >
            <X className="w-7 h-7 stroke-[2.5]" />
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-black shadow-md transition-colors ${
              isOverDismissZone
                ? 'bg-rose-600 text-white'
                : 'bg-[#0B2C2D]/90 text-[#F7F3EA] border border-white/20'
            }`}
          >
            {isOverDismissZone ? 'أفلت لإخفاء الجوهرة' : 'اسحب إلى ✕ للإخفاء'}
          </span>
        </div>
      )}

      {/* Draggable Floating Jewel Orb — Instant Single-Tap Open + Ultra-Slim Edge-Peek Idle Tucking */}
      {!isOpen && (
        <button
          type="button"
          aria-label="جوهرة الشمساوية"
          title="جوهرة الشمساوية — ضغطة واحدة لفتح القائمة، اسحب للتحريك، أو اسحب لأسفل ✕ للإخفاء"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={handleClick}
          onMouseEnter={resetIdleTimer}
          style={{
            left: `${displayX}px`,
            top: `${position.y}px`,
            width: `${JEWEL_SIZE}px`,
            height: `${JEWEL_SIZE}px`,
            touchAction: 'none',
          }}
          className={`fixed z-[125] rounded-full flex items-center justify-center select-none focus:outline-none ${
            isDragging
              ? isOverDismissZone
                ? 'cursor-grabbing scale-90 opacity-85 ring-2 ring-rose-500/80'
                : 'cursor-grabbing scale-105'
              : 'cursor-pointer transition-[left,transform] duration-300 ease-out'
          }`}
        >
          {/* Icon + Gear Ring dim & tuck deeply into edge in idle mode (slim Accessibility-style tab) */}
          <span
            className={`relative w-full h-full flex items-center justify-center transition-opacity duration-500 ${
              isTuckedToEdge ? 'opacity-[0.58]' : 'opacity-100'
            }`}
          >
            {/* Subtle Golden Edge Handle Rim when deeply tucked so user can spot & tap it easily */}
            {isTuckedToEdge && (
              <span
                aria-hidden="true"
                className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-8 rounded-full bg-[#FBBF24] shadow-[0_0_8px_rgba(251,191,36,0.85)] pointer-events-none ${
                  isNearLeftEdge ? 'right-0.5' : 'left-0.5'
                }`}
              />
            )}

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
            <span className="relative w-[46px] h-[46px] rounded-full bg-[#0B2C2D]/80 backdrop-blur-sm border border-[#FBBF24]/55 shadow-lg flex items-center justify-center overflow-hidden">
              <img
                src={iconSrc}
                onError={handleIconError}
                alt="صقر الشمساوية"
                draggable={false}
                className="w-10 h-10 object-contain pointer-events-none select-none"
              />
            </span>
          </span>

          {/* Unread counter badge (stays legible & peeks cleanly from screen edge during idle mode) */}
          {totalBadge > 0 && (
            <span
              className={`absolute ${badgeSideClass} min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border border-white shadow pointer-events-none transition-all duration-300 ${
                isTuckedToEdge ? 'opacity-95' : 'opacity-100'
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
