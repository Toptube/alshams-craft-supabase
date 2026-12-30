package com.alshams.craft;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the single unified ShamsForegroundService, arms the 15-minute AlarmManager wake-up,
 * and schedules the watchdog JobService automatically after device reboot or APK update.
 */
public class ShamsBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            ShamsKeepAliveReceiver.schedulePeriodic(context);
            ShamsWatchdogJobService.schedule(context);
            ShamsForegroundService.startUnified(context);
        }
    }
}
