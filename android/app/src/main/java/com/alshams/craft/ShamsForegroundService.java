package com.alshams.craft;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.LinearInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Single Unified Foreground Service for Al-Shamsawya (mediaPlayback|specialUse).
 * Carries BOTH:
 *  1) System-wide floating Al-Shamsawya Jewel (Falcon emblem + slow rotating gear ring, <=30% idle opacity, persisted drag position)
 *  2) Live background notifications & sync keep-alive
 *
 * Guarantees strictly ONE persistent notification in the Android notification shade.
 */
public class ShamsForegroundService extends Service {

    public static final String CHANNEL_ID = "alshams_core_service";
    public static final int NOTIFICATION_ID = 7001;

    public static final String ACTION_START = "com.alshams.craft.ACTION_START_UNIFIED_SERVICE";
    public static final String ACTION_SHOW_OVERLAY = "com.alshams.craft.ACTION_SHOW_OVERLAY";
    public static final String ACTION_HIDE_OVERLAY = "com.alshams.craft.ACTION_HIDE_OVERLAY";
    public static final String ACTION_STOP = "com.alshams.craft.ACTION_STOP_UNIFIED_SERVICE";

    private static final String PREFS_NAME = "alshams_jewel_prefs";
    private static final String KEY_POS_X = "jewel_x";
    private static final String KEY_POS_Y = "jewel_y";
    private static final String KEY_OVERLAY_ENABLED = "jewel_overlay_enabled";
    private static final float IDLE_ALPHA = 0.28f;
    private static final long IDLE_DELAY_MS = 4500L;

    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);
    private volatile boolean stoppedByUser = false;

    private WindowManager windowManager;
    private FrameLayout overlayRoot;
    private ObjectAnimator gearAnimator;
    private WindowManager.LayoutParams overlayParams;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable dimRunnable = () -> {
        if (overlayRoot != null) {
            overlayRoot.animate().alpha(IDLE_ALPHA).setDuration(420).start();
        }
    };

    public static boolean isRunning() {
        return RUNNING.get();
    }

    public static void startUnified(Context context) {
        Intent intent = new Intent(context, ShamsForegroundService.class);
        intent.setAction(ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent);
            } else {
                context.startService(intent);
            }
        } catch (Exception ignored) {
            // Android 12+ background FGS restriction fallback: schedule watchdog job
            ShamsWatchdogJobService.schedule(context);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        RUNNING.set(true);
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
        startAsUnifiedForeground();
        ShamsKeepAliveReceiver.schedulePeriodic(this);
        ShamsWatchdogJobService.schedule(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        RUNNING.set(true);
        stoppedByUser = false;
        startAsUnifiedForeground();

        String action = intent != null ? intent.getAction() : ACTION_START;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        if (ACTION_STOP.equals(action)) {
            stoppedByUser = true;
            ShamsKeepAliveReceiver.cancelAll(this);
            removeOverlayView();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        } else if (ACTION_HIDE_OVERLAY.equals(action)) {
            prefs.edit().putBoolean(KEY_OVERLAY_ENABLED, false).apply();
            removeOverlayView();
        } else if (ACTION_SHOW_OVERLAY.equals(action)) {
            prefs.edit().putBoolean(KEY_OVERLAY_ENABLED, true).apply();
            ensureOverlayAttached();
        } else {
            boolean enabled = prefs.getBoolean(KEY_OVERLAY_ENABLED, true);
            if (enabled) {
                ensureOverlayAttached();
            }
        }

        ShamsKeepAliveReceiver.schedulePeriodic(this);
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "خدمة الشمساوية الموحدة",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("إشعار واحد موحّد لجوهرة الشمساوية العايمة والإشعارات الحية والمزامنة");
            channel.setShowBadge(false);
            channel.setSound(null, null);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildUnifiedNotification() {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, piFlags);

        int smallIcon = getResources().getIdentifier("ic_alshams_notif", "drawable", getPackageName());
        if (smallIcon == 0) {
            smallIcon = getApplicationInfo().icon;
        }

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("الشمساوية")
                .setContentText("الجوهرة العايمة والإشعارات الحية تعملان في الخلفية")
                .setSmallIcon(smallIcon)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .build();
    }

    private void startAsUnifiedForeground() {
        Notification notification = buildUnifiedNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            int fgsTypes = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    | ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            startForeground(NOTIFICATION_ID, notification, fgsTypes);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private int dpToPx(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    private void ensureOverlayAttached() {
        if (overlayRoot != null || windowManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            return;
        }

        int sizePx = dpToPx(64);
        int innerSizePx = dpToPx(46);

        FrameLayout container = new FrameLayout(this);
        container.setClipChildren(false);
        container.setClipToPadding(false);

        // Subtle translucent circular backing
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(Color.parseColor("#CC0B2C2D"));
        bg.setStroke(dpToPx(1), Color.parseColor("#99FBBF24"));
        FrameLayout coreDisc = new FrameLayout(this);
        coreDisc.setBackground(bg);
        FrameLayout.LayoutParams coreLp = new FrameLayout.LayoutParams(innerSizePx, innerSizePx, Gravity.CENTER);
        container.addView(coreDisc, coreLp);

        // Slowly rotating gear ring
        ImageView gearRing = new ImageView(this);
        int gearRes = getResources().getIdentifier("ic_alshams_gear_ring", "drawable", getPackageName());
        if (gearRes != 0) {
            gearRing.setImageResource(gearRes);
        }
        gearRing.setScaleType(ImageView.ScaleType.FIT_CENTER);
        FrameLayout.LayoutParams gearLp = new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER);
        container.addView(gearRing, gearLp);

        // Al-Shamsawya Falcon transparent mascot icon
        ImageView falconView = new ImageView(this);
        int falconRes = getResources().getIdentifier("falcon_mascot_transparent", "drawable", getPackageName());
        if (falconRes == 0) {
            falconRes = getResources().getIdentifier("alshams_falcon_emblem", "drawable", getPackageName());
        }
        if (falconRes != 0) {
            falconView.setImageResource(falconRes);
        }
        falconView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int iconPad = dpToPx(5);
        falconView.setPadding(iconPad, iconPad, iconPad, iconPad);
        FrameLayout.LayoutParams falconLp = new FrameLayout.LayoutParams(innerSizePx, innerSizePx, Gravity.CENTER);
        container.addView(falconView, falconLp);

        gearAnimator = ObjectAnimator.ofFloat(gearRing, View.ROTATION, 0f, 360f);
        gearAnimator.setDuration(18000L);
        gearAnimator.setRepeatCount(ValueAnimator.INFINITE);
        gearAnimator.setInterpolator(new LinearInterpolator());
        gearAnimator.start();

        DisplayMetrics dm = getResources().getDisplayMetrics();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        int defaultX = Math.max(0, dm.widthPixels - sizePx - dpToPx(12));
        int defaultY = Math.max(dpToPx(120), dm.heightPixels / 3);
        int savedX = prefs.getInt(KEY_POS_X, defaultX);
        int savedY = prefs.getInt(KEY_POS_Y, defaultY);

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        overlayParams = new WindowManager.LayoutParams(
                sizePx,
                sizePx,
                layoutType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
        );
        overlayParams.gravity = Gravity.TOP | Gravity.START;
        overlayParams.x = Math.max(0, Math.min(savedX, Math.max(0, dm.widthPixels - sizePx)));
        overlayParams.y = Math.max(dpToPx(32), Math.min(savedY, Math.max(dpToPx(32), dm.heightPixels - sizePx - dpToPx(48))));

        container.setOnTouchListener(new View.OnTouchListener() {
            private int initialX;
            private int initialY;
            private float initialTouchX;
            private float initialTouchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        mainHandler.removeCallbacks(dimRunnable);
                        container.animate().alpha(1.0f).setDuration(120).start();
                        initialX = overlayParams.x;
                        initialY = overlayParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = Math.round(event.getRawX() - initialTouchX);
                        int dy = Math.round(event.getRawY() - initialTouchY);
                        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                            moved = true;
                        }
                        DisplayMetrics currentDm = getResources().getDisplayMetrics();
                        overlayParams.x = Math.max(0, Math.min(initialX + dx, Math.max(0, currentDm.widthPixels - sizePx)));
                        overlayParams.y = Math.max(dpToPx(24), Math.min(initialY + dy, Math.max(dpToPx(24), currentDm.heightPixels - sizePx - dpToPx(32))));
                        if (windowManager != null && overlayRoot != null) {
                            windowManager.updateViewLayout(overlayRoot, overlayParams);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        prefs.edit()
                                .putInt(KEY_POS_X, overlayParams.x)
                                .putInt(KEY_POS_Y, overlayParams.y)
                                .apply();
                        scheduleDim();
                        if (!moved) {
                            openAppWithJewelMenu();
                        }
                        return true;
                    default:
                        return false;
                }
            }
        });

        try {
            windowManager.addView(container, overlayParams);
            overlayRoot = container;
            scheduleDim();
        } catch (Exception ignored) {
            overlayRoot = null;
        }
    }

    private void scheduleDim() {
        mainHandler.removeCallbacks(dimRunnable);
        mainHandler.postDelayed(dimRunnable, IDLE_DELAY_MS);
    }

    private void openAppWithJewelMenu() {
        ShamsNativePlugin.markOpenMenuRequested();
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        intent.putExtra(MainActivity.EXTRA_OPEN_JEWEL_MENU, true);
        startActivity(intent);
    }

    private void removeOverlayView() {
        mainHandler.removeCallbacks(dimRunnable);
        if (gearAnimator != null) {
            gearAnimator.cancel();
            gearAnimator = null;
        }
        if (overlayRoot != null && windowManager != null) {
            try {
                windowManager.removeView(overlayRoot);
            } catch (Exception ignored) {
            }
            overlayRoot = null;
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (!stoppedByUser) {
            ShamsKeepAliveReceiver.scheduleImmediateRestart(this, 5000L);
            ShamsKeepAliveReceiver.schedulePeriodic(this);
            ShamsWatchdogJobService.schedule(this);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        removeOverlayView();
        RUNNING.set(false);
        if (!stoppedByUser) {
            ShamsKeepAliveReceiver.scheduleImmediateRestart(this, 5000L);
            ShamsKeepAliveReceiver.schedulePeriodic(this);
            ShamsWatchdogJobService.schedule(this);
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
