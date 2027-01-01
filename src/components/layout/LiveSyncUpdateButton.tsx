import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useAppUpdateStatus } from '../../services/appUpdateService';

export interface LiveSyncUpdateButtonProps {
  buttonStyle?: React.CSSProperties;
  buttonRadiusClass?: string;
  sizeClass?: string;
  onManualSync?: () => void;
}

/**
 * Top-bar Online/Offline & One-Tap In-Place Update Indicator:
 * - Green Refresh icon when Online
 * - Gray Refresh icon when Offline
 * - Shows a Download badge + lightweight floating notice when an update is ready
 *   (in-place APK update on Android, silent auto-update on Windows/Linux Electron,
 *    instant clean refresh on Safari/iOS & Web PWA)
 */
export const LiveSyncUpdateButton: React.FC<LiveSyncUpdateButtonProps> = ({
  buttonStyle,
  buttonRadiusClass,
  sizeClass,
  onManualSync,
}) => {
  const {
    isOnline,
    platform,
    hasUpdate,
    status,
    downloadPercent,
    latestVersion,
    noticeText,
    bannerDismissed,
    checkNow,
    applyUpdate,
    dismissBanner,
  } = useAppUpdateStatus();

  const isBusy = status === 'checking' || status === 'downloading';
  const showUpdateChip = (hasUpdate && !bannerDismissed) || Boolean(noticeText);

  const handleClick = async () => {
    if (hasUpdate && isOnline) {
      await applyUpdate();
      return;
    }
    if (onManualSync && isOnline) {
      try {
        onManualSync();
      } catch {}
    }
    if (platform === 'ios_safari' && isOnline && !hasUpdate) {
      // On iOS/Safari, tapping when online checks immediately; if update is found, user gets chip or instant refresh
      await checkNow(true);
      return;
    }
    await checkNow(true);
  };

  const resolvedSizeClass = sizeClass || 'w-7 h-7 sm:w-8 sm:h-8';
  const resolvedRadiusClass = buttonRadiusClass || 'rounded-xl';

  const tooltipTitle = !isOnline
    ? 'غير متصل بالإنترنت (وضع أوفلاين)'
    : hasUpdate
    ? `يوجد تحديث جديد${latestVersion ? ` (v${latestVersion})` : ''} — اضغط للتحديث الفوري`
    : status === 'downloading'
    ? `جاري تنزيل التحديث (${downloadPercent}%)`
    : 'متصل أونلاين — اضغط للتحديث وفحص الإصدارات الجديدة';

  const colorClasses = !isOnline
    ? 'bg-stone-200/80 dark:bg-stone-800/80 border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
    : hasUpdate
    ? 'bg-emerald-600/15 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/25'
    : 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/45 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:border-emerald-500';

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={tooltipTitle}
        title={tooltipTitle}
        style={buttonStyle && !hasUpdate && isOnline ? undefined : buttonStyle}
        className={`relative ${resolvedSizeClass} ${resolvedRadiusClass} border flex items-center justify-center transition cursor-pointer active:scale-95 ${colorClasses}`}
      >
        {/* Main Refresh Icon: Green when online, Gray when offline */}
        <RefreshCw
          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform ${
            isBusy ? 'animate-spin' : ''
          }`}
        />

        {/* Online / Offline status dot OR Download badge when update is available */}
        {hasUpdate && isOnline ? (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#EA580C] text-white border border-white dark:border-[#0B152B] flex items-center justify-center shadow-sm animate-bounce"
          >
            <Download className="w-2.5 h-2.5 stroke-[2.8]" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-white dark:border-[#0B152B] ${
              isOnline ? 'bg-emerald-500' : 'bg-stone-400 dark:bg-stone-500'
            }`}
          />
        )}
      </button>

      {/* Lightweight non-blocking floating update/status chip */}
      {showUpdateChip && (
        <div
          dir="rtl"
          role="status"
          className="fixed sm:absolute left-2 sm:left-0 top-14 sm:top-full sm:mt-2 z-[95] flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#0B2C2D] text-[#F7F3EA] border border-emerald-400/60 shadow-xl max-w-[270px] sm:w-max sm:max-w-[300px] animate-in fade-in slide-in-from-top-1 duration-150"
        >
          <button
            type="button"
            onClick={() => (hasUpdate && isOnline ? void applyUpdate() : dismissBanner())}
            className="flex items-center gap-2 text-right cursor-pointer min-w-0"
          >
            <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              {status === 'downloading' ? (
                <RefreshCw className="w-3.5 h-3.5 text-emerald-300 animate-spin" />
              ) : hasUpdate ? (
                <Download className="w-3.5 h-3.5 text-[#FBBF24]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-emerald-300" />
              )}
            </span>
            <span className="text-[11px] font-bold leading-snug text-right">
              {noticeText
                ? noticeText
                : status === 'downloading'
                ? `جاري تنزيل التحديث${downloadPercent > 0 ? ` (${downloadPercent}%)` : '...'}`
                : status === 'ready'
                ? `التحديث جاهز${latestVersion ? ` v${latestVersion}` : ''} — اضغط للتثبيت`
                : `يوجد تحديث جديد${latestVersion ? ` v${latestVersion}` : ''} — برجاء التحديث`}
            </span>
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="إغلاق التنبيه"
            className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default LiveSyncUpdateButton;
