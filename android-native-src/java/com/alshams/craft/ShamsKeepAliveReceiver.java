package com.alshams.craft;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;

/**
 * Periodic & Re-arm Wake-up Receiver powered by AlarmManager.setExactAndAllowWhileIdle.
 * Runs every 15 minutes (even in Doze mode) and immediately after service death/task removal
 * to verify ShamsForegroundService is alive and revive it if killed by the OS.
 */
public class ShamsKeepAliveReceiver extends BroadcastReceiver {

    public static final String ACTION_KEEP_ALIVE_PING = "com.alshams.craft.ACTION_KEEP_ALIVE_PING";
    public static final String ACTION_IMMEDIATE_REVIVE = "com.alshams.craft.ACTION_IMMEDIATE_REVIVE";

    private static final int REQUEST_CODE_PERIODIC = 7021;
    private static final int REQUEST_CODE_IMMEDIATE = 7022;
    private static final long PERIODIC_INTERVAL_MS = 15L * 60L * 1000L;

    public static void schedulePeriodic(Context context) {
        if (context == null) return;
        scheduleAlarm(context, ACTION_KEEP_ALIVE_PING, REQUEST_CODE_PERIODIC, PERIODIC_INTERVAL_MS);
    }

    public static void scheduleImmediateRestart(Context context, long delayMs) {
        if (context == null) return;
        long safeDelay = Math.max(3000L, delayMs);
        scheduleAlarm(context, ACTION_IMMEDIATE_REVIVE, REQUEST_CODE_IMMEDIATE, safeDelay);
    }

    public static void cancelAll(Context context) {
        if (context == null) return;
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        alarmManager.cancel(buildPendingIntent(context, ACTION_KEEP_ALIVE_PING, REQUEST_CODE_PERIODIC));
        alarmManager.cancel(buildPendingIntent(context, ACTION_IMMEDIATE_REVIVE, REQUEST_CODE_IMMEDIATE));
    }

    private static PendingIntent buildPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context.getApplicationContext(), ShamsKeepAliveReceiver.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context.getApplicationContext(), requestCode, intent, flags);
    }

    private static void scheduleAlarm(Context context, String action, int requestCode, long delayMs) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        PendingIntent pi = buildPendingIntent(context, action, requestCode);
        long triggerAt = SystemClock.elapsedRealtime() + delayMs;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                } else {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                alarmManager.setExact(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (SecurityException se) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                } else {
                    alarmManager.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                }
            } catch (Exception ignored) {
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        Context appCtx = context.getApplicationContext();

        // Always re-arm the next 15-minute wake-up cycle first so Doze cannot break the chain
        schedulePeriodic(appCtx);
        ShamsWatchdogJobService.schedule(appCtx);

        if (!ShamsForegroundService.isRunning()) {
            ShamsForegroundService.startUnified(appCtx);
        }
    }
}
