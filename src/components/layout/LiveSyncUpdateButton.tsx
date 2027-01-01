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
    releaseNotes,
    noticeText,
    bannerDismissed,
    prefetchedReady,
    checkNow,
    applyUpdate,
    refreshCurrentPage,
    dismissBanner,
  } = useAppUpdateStatus();

  const isBusy = status === 'checking' || status === 'downloading';
  const showUpdateChip = (hasUpdate && !bannerDismissed) || Boolean(noticeText);

  const handleClick = async () => {
    if (!isOnline) {
      await checkNow(true);
      return;
    }

    if (hasUpdate) {
      await applyUpdate();
      return;
    }

    if (onManualSync) {
      try {
        onManualSync();
      } catch {}
    }

    const res = await checkNow(true);
    if (res.hasUpdate) {
      // On Web / Safari, user explicitly tapped Refresh — pull the fresh deployed bundle immediately!
      if (platform === 'web_pwa' || platform === 'ios_safari') {
        await applyUpdate();
      }
      // On Android APK / Electron Desktop, the Download badge & ready card appear right away for 1-tap install
      return;
    }

    // Already on latest version — still genuinely refresh the page fresh (no stale cache!) and show confirmation
    await refreshCurrentPage(res.currentVersion);
  };

  const resolvedSizeClass = sizeClass || 'w-7 h-7 sm:w-8 sm:h-8';
  const resolvedRadiusClass = buttonRadiusClass || 'rounded-xl';

  const tooltipTitle = !isOnline
    ? 'غير متصل بالإنترنت (وضع أوفلاين)'
    : hasUpdate
    ? `يوجد تحديث جديد${latestVersion ? ` (v${latestVersion})` : ''} — اضغط للتحديث الفوري`
    : status === 'downloading'
    ? `جاري تنزيل التحديث بهدوء (${downloadPercent}%)`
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

      {/* Quiet, non-blocking floating update card with brief What's New preview */}
      {showUpdateChip && (
        <div
          dir="rtl"
          role="status"
          className="fixed sm:absolute left-2 sm:left-0 top-14 sm:top-full sm:mt-2 z-[95] flex flex-col gap-1.5 px-3 py-2.5 rounded-2xl bg-[#0B2C2D] text-[#F7F3EA] border border-emerald-400/60 shadow-2xl max-w-[290px] sm:w-[300px] animate-in fade-in slide-in-from-top-1 duration-150"
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => (hasUpdate && isOnline ? void applyUpdate() : dismissBanner())}
              className="flex items-start gap-2 text-right cursor-pointer min-w-0 flex-1"
            >
              <span className="w-6 h-6 mt-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                {status === 'downloading' ? (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-300 animate-spin" />
                ) : hasUpdate ? (
                  <Download className="w-3.5 h-3.5 text-[#FBBF24]" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-300" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-black leading-snug block text-right">
                  {noticeText
                    ? noticeText
                    : status === 'downloading'
                    ? `جاري تنزيل التحديث بهدوء${downloadPercent > 0 ? ` (${downloadPercent}%)` : '...'}`
                    : status === 'ready' || prefetchedReady
                    ? `التحديث جاهز${latestVersion ? ` v${latestVersion}` : ''} — اضغط للتثبيت الفوري`
                    : `يوجد تحديث جديد${latestVersion ? ` v${latestVersion}` : ''} — برجاء التحديث`}
                </span>
                {hasUpdate && !noticeText && releaseNotes && (
                  <span className="mt-1 block text-[10px] font-semibold text-emerald-100/85 leading-relaxed line-clamp-2">
                    ما الجديد: {releaseNotes}
                  </span>
                )}
              </div>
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

          {hasUpdate && isOnline && status !== 'downloading' && !noticeText && (
            <button
              type="button"
              onClick={() => void applyUpdate()}
              className="w-full py-1.5 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-black transition cursor-pointer active:scale-[0.98]"
            >
              {status === 'ready' || prefetchedReady ? 'تثبيت التحديث الآن' : 'تحديث الآن'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default LiveSyncUpdateButton;
