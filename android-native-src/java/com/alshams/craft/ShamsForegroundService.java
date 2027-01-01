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
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.LinearInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Single Unified Foreground Service for Al-Shamsawya (mediaPlayback|specialUse).
 * Carries BOTH:
 *  1) System-wide floating Al-Shamsawya Jewel — IDENTICAL circular 10-action radial hub
 *     as the in-app Jewel, instant single-tap opening, smooth edge-peek idle tucking,
 *     custom Saqr & Shamosa icons, and live red unread badges per action.
 *  2) Live background notifications (high-importance sound channel) & sync keep-alive
 *
 * Guarantees strictly ONE persistent foreground notification (ID 7001), while real incoming
 * alerts appear as high-priority heads-up notifications WITH sound & vibration!
 */
public class ShamsForegroundService extends Service {

    public static final String CHANNEL_ID = "alshams_core_service";
    public static final String ALERTS_CHANNEL_ID = "alshams_live_alerts_v2";
    public static final int NOTIFICATION_ID = 7001;
    private static final AtomicInteger ALERT_NOTIFICATION_SEQ = new AtomicInteger(7100);
    private static volatile String lastPostedAlertSig = "";
    private static volatile long lastPostedAlertAt = 0L;

    public static final String ACTION_START = "com.alshams.craft.ACTION_START_UNIFIED_SERVICE";
    public static final String ACTION_SHOW_OVERLAY = "com.alshams.craft.ACTION_SHOW_OVERLAY";
    public static final String ACTION_HIDE_OVERLAY = "com.alshams.craft.ACTION_HIDE_OVERLAY";
    public static final String ACTION_SET_VISIBILITY_MODE = "com.alshams.craft.ACTION_SET_VISIBILITY_MODE";
    public static final String ACTION_APP_FOREGROUND = "com.alshams.craft.ACTION_APP_FOREGROUND";
    public static final String ACTION_APP_BACKGROUND = "com.alshams.craft.ACTION_APP_BACKGROUND";
    public static final String ACTION_UPDATE_BADGE = "com.alshams.craft.ACTION_UPDATE_BADGE";
    public static final String ACTION_UPDATE_SUMMARY = "com.alshams.craft.ACTION_UPDATE_SUMMARY";
    public static final String ACTION_STOP = "com.alshams.craft.ACTION_STOP_UNIFIED_SERVICE";

    public static final String EXTRA_BADGE_COUNT = "badge_count";
    public static final String EXTRA_PRIVATE_STORE_COUNT = "private_store_count";
    public static final String EXTRA_PUBLIC_MARKET_COUNT = "public_market_count";
    public static final String EXTRA_ADMIN_MESSAGES_COUNT = "admin_messages_count";
    public static final String EXTRA_FAMILY_MESSAGES_COUNT = "family_messages_count";
    public static final String EXTRA_GENERAL_COUNT = "general_count";
    public static final String EXTRA_LATEST_TITLE = "latest_title";
    public static final String EXTRA_LATEST_BODY = "latest_body";
    public static final String EXTRA_LATEST_CATEGORY = "latest_category";
    public static final String EXTRA_SHOW_INSIDE_APP = "show_inside_app";
    public static final String EXTRA_SHOW_OUTSIDE_APP = "show_outside_app";

    private static final String PREFS_NAME = "alshams_jewel_prefs";
    private static final String KEY_POS_X = "jewel_x";
    private static final String KEY_POS_Y = "jewel_y";
    private static final String KEY_OVERLAY_ENABLED = "jewel_overlay_enabled";
    private static final String KEY_SHOW_INSIDE_APP = "jewel_show_inside_app";
    private static final String KEY_SHOW_OUTSIDE_APP = "jewel_show_outside_app";
    private static final String KEY_BADGE_COUNT = "jewel_badge_count";
    private static final String KEY_PRIVATE_STORE_COUNT = "jewel_private_store_count";
    private static final String KEY_PUBLIC_MARKET_COUNT = "jewel_public_market_count";
    private static final String KEY_ADMIN_MESSAGES_COUNT = "jewel_admin_messages_count";
    private static final String KEY_FAMILY_MESSAGES_COUNT = "jewel_family_messages_count";
    private static final String KEY_GENERAL_COUNT = "jewel_general_count";
    private static final String KEY_LATEST_TITLE = "jewel_latest_title";
    private static final String KEY_LATEST_BODY = "jewel_latest_body";
    private static final String KEY_LATEST_CATEGORY = "jewel_latest_category";

    private static final float IDLE_ALPHA = 0.42f;
    private static final float BADGE_IDLE_ALPHA = 0.96f;
    private static final long IDLE_DELAY_MS = 4500L;
    private static final long SOUND_COOLDOWN_MS = 2500L;

    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);
    private static volatile boolean APP_IN_FOREGROUND = false;
    private volatile boolean stoppedByUser = false;

    private WindowManager windowManager;
    private FrameLayout overlayRoot;
    private FrameLayout iconGroup;
    private TextView badgeView;
    private WindowManager.LayoutParams overlayParams;
    private ObjectAnimator gearAnimator;
    private ObjectAnimator radialGearAnimator;
    private ValueAnimator edgeAnimator;

    // Fullscreen circular 11-action Radial Hub (exact visual & functional parity with in-app AlShamsJewel)
    private FrameLayout radialMenuRoot;

    // Bottom-center circular ✕ dismiss target shown while dragging the floating Jewel
    private LinearLayout dismissTargetRoot;
    private TextView dismissCircleView;
    private TextView dismissLabelView;
    private boolean isHoveringDismissTarget = false;

    private volatile int currentBadgeCount = 0;
    private volatile int privateStoreCount = 0;
    private volatile int publicMarketCount = 0;
    private volatile int adminMessagesCount = 0;
    private volatile int familyMessagesCount = 0;
    private volatile int generalCount = 0;
    private volatile String latestTitle = "";
    private volatile String latestBody = "";
    private volatile String latestCategory = "general";

    private boolean isTuckedToEdge = false;
    private boolean isTuckedLeft = false;
    private long lastSoundPlayedAt = 0L;

    private static class RadialItemSpec {
        final String actionId;
        final String shortLabel;
        final String glyph;
        final String bgHex;
        final String borderHex;
        final String textHex;
        final int badgeCount;

        RadialItemSpec(
                String actionId,
                String shortLabel,
                String glyph,
                String bgHex,
                String borderHex,
                String textHex,
                int badgeCount
        ) {
            this.actionId = actionId;
            this.shortLabel = shortLabel;
            this.glyph = glyph;
            this.bgHex = bgHex;
            this.borderHex = borderHex;
            this.textHex = textHex;
            this.badgeCount = badgeCount;
        }
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable dimRunnable = () -> {
        if (radialMenuRoot != null) {
            return; // Keep awake while radial menu is open
        }
        if (iconGroup != null) {
            iconGroup.animate().alpha(IDLE_ALPHA).setDuration(360).start();
        }
        if (badgeView != null && badgeView.getVisibility() == View.VISIBLE) {
            badgeView.animate().alpha(BADGE_IDLE_ALPHA).setDuration(360).start();
        }
        tuckToNearestEdge();
    };

    public static boolean isRunning() {
        return RUNNING.get();
    }

    public static boolean isOverlayEnabled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_SHOW_OUTSIDE_APP, prefs.getBoolean(KEY_OVERLAY_ENABLED, true));
    }

    public static boolean isShowInsideAppEnabled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_SHOW_INSIDE_APP, true);
    }

    public static boolean isShowOutsideAppEnabled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_SHOW_OUTSIDE_APP, prefs.getBoolean(KEY_OVERLAY_ENABLED, true));
    }

    public static void saveVisibilityMode(Context context, boolean showInsideApp, boolean showOutsideApp) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_SHOW_INSIDE_APP, showInsideApp)
                .putBoolean(KEY_SHOW_OUTSIDE_APP, showOutsideApp)
                .putBoolean(KEY_OVERLAY_ENABLED, showOutsideApp)
                .apply();
    }

    public static void onAppForegroundChanged(Context context, boolean inForeground) {
        APP_IN_FOREGROUND = inForeground;
        if (!RUNNING.get()) return;
        Intent intent = new Intent(context, ShamsForegroundService.class);
        intent.setAction(inForeground ? ACTION_APP_FOREGROUND : ACTION_APP_BACKGROUND);
        try {
            context.startService(intent);
        } catch (Exception ignored) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent);
                }
            } catch (Exception ignored2) {
            }
        }
    }

    public static void saveBadgeCount(Context context, int count) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putInt(KEY_BADGE_COUNT, Math.max(0, count)).apply();
    }

    public static void saveNotificationSummary(
            Context context,
            int total,
            int privateStore,
            int publicMarket,
            int adminMessages,
            int familyMessages,
            int general,
            String latestTitle,
            String latestBody,
            String latestCategory
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit()
                .putInt(KEY_BADGE_COUNT, Math.max(0, total))
                .putInt(KEY_PRIVATE_STORE_COUNT, Math.max(0, privateStore))
                .putInt(KEY_PUBLIC_MARKET_COUNT, Math.max(0, publicMarket))
                .putInt(KEY_ADMIN_MESSAGES_COUNT, Math.max(0, adminMessages))
                .putInt(KEY_FAMILY_MESSAGES_COUNT, Math.max(0, familyMessages))
                .putInt(KEY_GENERAL_COUNT, Math.max(0, general))
                .putString(KEY_LATEST_TITLE, latestTitle != null ? latestTitle : "")
                .putString(KEY_LATEST_BODY, latestBody != null ? latestBody : "")
                .putString(KEY_LATEST_CATEGORY, latestCategory != null ? latestCategory : "general")
                .apply();
    }

    private static String formatBadgeText(int count) {
        if (count > 99) {
            return "\u0669\u0669+";
        }
        String raw = String.valueOf(count);
        StringBuilder sb = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c >= '0' && c <= '9') {
                sb.append((char) ('\u0660' + (c - '0')));
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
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
            ShamsWatchdogJobService.schedule(context);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        RUNNING.set(true);
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        loadPersistedSummary();
        createNotificationChannel();
        startAsUnifiedForeground();
        ShamsKeepAliveReceiver.schedulePeriodic(this);
        ShamsWatchdogJobService.schedule(this);
    }

    private void loadPersistedSummary() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        currentBadgeCount = prefs.getInt(KEY_BADGE_COUNT, 0);
        privateStoreCount = prefs.getInt(KEY_PRIVATE_STORE_COUNT, 0);
        publicMarketCount = prefs.getInt(KEY_PUBLIC_MARKET_COUNT, 0);
        adminMessagesCount = prefs.getInt(KEY_ADMIN_MESSAGES_COUNT, 0);
        familyMessagesCount = prefs.getInt(KEY_FAMILY_MESSAGES_COUNT, 0);
        generalCount = prefs.getInt(KEY_GENERAL_COUNT, 0);
        latestTitle = prefs.getString(KEY_LATEST_TITLE, "");
        latestBody = prefs.getString(KEY_LATEST_BODY, "");
        latestCategory = prefs.getString(KEY_LATEST_CATEGORY, "general");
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
            saveVisibilityMode(this, isShowInsideAppEnabled(this), false);
            removeOverlayView();
        } else if (ACTION_SHOW_OVERLAY.equals(action)) {
            saveVisibilityMode(this, isShowInsideAppEnabled(this), true);
            refreshOverlayVisibilityForCurrentState();
        } else if (ACTION_SET_VISIBILITY_MODE.equals(action)) {
            boolean showInside = intent == null || intent.getBooleanExtra(EXTRA_SHOW_INSIDE_APP, true);
            boolean showOutside = intent == null || intent.getBooleanExtra(EXTRA_SHOW_OUTSIDE_APP, true);
            saveVisibilityMode(this, showInside, showOutside);
            refreshOverlayVisibilityForCurrentState();
        } else if (ACTION_APP_FOREGROUND.equals(action)) {
            APP_IN_FOREGROUND = true;
            refreshOverlayVisibilityForCurrentState();
        } else if (ACTION_APP_BACKGROUND.equals(action)) {
            APP_IN_FOREGROUND = false;
            refreshOverlayVisibilityForCurrentState();
        } else if (ACTION_UPDATE_BADGE.equals(action)) {
            int previousCount = currentBadgeCount;
            int count = intent != null ? Math.max(0, intent.getIntExtra(EXTRA_BADGE_COUNT, 0)) : 0;
            currentBadgeCount = count;
            prefs.edit().putInt(KEY_BADGE_COUNT, count).apply();
            mainHandler.post(() -> {
                updateBadgeView(count);
                if (count > previousCount && !APP_IN_FOREGROUND) {
                    notifyIncomingBackgroundAlert();
                }
            });
        } else if (ACTION_UPDATE_SUMMARY.equals(action)) {
            int previousCount = currentBadgeCount;
            if (intent != null) {
                currentBadgeCount = Math.max(0, intent.getIntExtra(EXTRA_BADGE_COUNT, 0));
                privateStoreCount = Math.max(0, intent.getIntExtra(EXTRA_PRIVATE_STORE_COUNT, 0));
                publicMarketCount = Math.max(0, intent.getIntExtra(EXTRA_PUBLIC_MARKET_COUNT, 0));
                adminMessagesCount = Math.max(0, intent.getIntExtra(EXTRA_ADMIN_MESSAGES_COUNT, 0));
                familyMessagesCount = Math.max(0, intent.getIntExtra(EXTRA_FAMILY_MESSAGES_COUNT, 0));
                generalCount = Math.max(0, intent.getIntExtra(EXTRA_GENERAL_COUNT, 0));
                String t = intent.getStringExtra(EXTRA_LATEST_TITLE);
                String b = intent.getStringExtra(EXTRA_LATEST_BODY);
                String c = intent.getStringExtra(EXTRA_LATEST_CATEGORY);
                latestTitle = t != null ? t : "";
                latestBody = b != null ? b : "";
                latestCategory = c != null ? c : "general";
            }
            mainHandler.post(() -> {
                updateBadgeView(currentBadgeCount);
                if (radialMenuRoot != null) {
                    showRadialMenuOverlay();
                }
                if (currentBadgeCount > previousCount) {
                    if (!APP_IN_FOREGROUND) {
                        notifyIncomingBackgroundAlert();
                    }
                    if (latestTitle != null && !latestTitle.trim().isEmpty()) {
                        String targetAction = mapCategoryToAction(latestCategory);
                        String kind = "private_store".equals(latestCategory) ? "order" : "urgent";
                        postLiveAlertNotification(
                                ShamsForegroundService.this,
                                latestTitle,
                                latestBody,
                                targetAction,
                                kind
                        );
                    }
                }
            });
        } else {
            refreshOverlayVisibilityForCurrentState();
        }

        ShamsKeepAliveReceiver.schedulePeriodic(this);
        return START_STICKY;
    }

    private void refreshOverlayVisibilityForCurrentState() {
        mainHandler.post(() -> {
            if (APP_IN_FOREGROUND) {
                removeOverlayView();
                return;
            }
            if (isShowOutsideAppEnabled(this)) {
                ensureOverlayAttached();
            } else {
                removeOverlayView();
            }
        });
    }

    private void notifyIncomingBackgroundAlert() {
        if (overlayRoot != null && isTuckedToEdge) {
            untuckFromEdge();
            if (iconGroup != null) {
                iconGroup.animate().alpha(1.0f).setDuration(180).start();
            }
            scheduleDim(6500L);
        }
        playSystemNotificationChime();
    }

    private void playSystemNotificationChime() {
        long now = System.currentTimeMillis();
        if (now - lastSoundPlayedAt < SOUND_COOLDOWN_MS) return;
        lastSoundPlayedAt = now;
        try {
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (soundUri != null) {
                Ringtone ringtone = RingtoneManager.getRingtone(getApplicationContext(), soundUri);
                if (ringtone != null) {
                    ringtone.play();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static String mapCategoryToAction(@Nullable String category) {
        if ("private_store".equals(category)) return "store_orders";
        if ("admin_messages".equals(category)) return "admin_messages";
        if ("family_messages".equals(category)) return "family";
        return "notifications";
    }

    public static void ensureLiveAlertsChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                NotificationChannel alertsChannel = new NotificationChannel(
                        ALERTS_CHANNEL_ID,
                        "تنبيهات وإشعارات الشمساوية",
                        NotificationManager.IMPORTANCE_HIGH
                );
                alertsChannel.setDescription("إشعارات الطلبيات والرسائل وتنبيهات الورشة الفورية بصوت واهتزاز");
                alertsChannel.setShowBadge(true);
                alertsChannel.enableLights(true);
                alertsChannel.enableVibration(true);
                alertsChannel.setVibrationPattern(new long[]{0L, 280L, 120L, 320L});
                alertsChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (soundUri != null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                    alertsChannel.setSound(soundUri, attrs);
                }
                manager.createNotificationChannel(alertsChannel);
            }
        }
    }

    public static boolean postLiveAlertNotification(
            Context context,
            String title,
            String body,
            @Nullable String targetAction,
            @Nullable String kind
    ) {
        if (context == null || title == null || title.trim().isEmpty()) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }

        String safeTitle = title.trim();
        String safeBody = body != null && !body.trim().isEmpty()
                ? body.trim()
                : "إشعار جديد من منظومة الشمساوية";
        String sig = safeTitle + "|" + safeBody;
        long now = System.currentTimeMillis();
        if (sig.equals(lastPostedAlertSig) && (now - lastPostedAlertAt) < 12_000L) {
            return false;
        }
        lastPostedAlertSig = sig;
        lastPostedAlertAt = now;

        ensureLiveAlertsChannel(context);

        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            return false;
        }

        String resolvedAction = (targetAction != null && !targetAction.trim().isEmpty())
                ? targetAction.trim()
                : "notifications";

        int notifId = ALERT_NOTIFICATION_SEQ.getAndIncrement();
        if (notifId > 7199) {
            ALERT_NOTIFICATION_SEQ.set(7100);
            notifId = 7100;
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        launchIntent.putExtra(MainActivity.EXTRA_OPEN_JEWEL_MENU, true);
        launchIntent.putExtra(MainActivity.EXTRA_JEWEL_ACTION, resolvedAction);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, notifId, launchIntent, piFlags);

        int smallIcon = context.getResources().getIdentifier("ic_alshams_notif", "drawable", context.getPackageName());
        if (smallIcon == 0) {
            smallIcon = context.getApplicationInfo().icon;
        }

        long[] vibratePattern = "order".equals(kind)
                ? new long[]{0L, 400L, 140L, 400L, 140L, 500L}
                : new long[]{0L, 280L, 120L, 320L};

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, ALERTS_CHANNEL_ID)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                .setSmallIcon(smallIcon)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setVibrate(vibratePattern)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        if (soundUri != null) {
            builder.setSound(soundUri);
        }

        try {
            manager.notify(notifId, builder.build());
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                // Clean up any legacy notification channels so only ONE persistent service entry ever exists
                try {
                    manager.deleteNotificationChannel("alshams_jewel_channel");
                    manager.deleteNotificationChannel("alshams_floating_jewel");
                    manager.deleteNotificationChannel("alshams_bg_service");
                } catch (Exception ignored) {
                }
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "جوهرة الشمساوية",
                        NotificationManager.IMPORTANCE_MIN
                );
                channel.setDescription("إشعار واحد موحّد لجوهرة الشمساوية والإشعارات الحية");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                channel.enableLights(false);
                channel.enableVibration(false);
                manager.createNotificationChannel(channel);
            }
        }
        ensureLiveAlertsChannel(this);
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
                .setContentTitle("جوهرة الشمساوية")
                .setContentText("الإشعارات والجوهرة تعملان بهدوء")
                .setSmallIcon(smallIcon)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_DEFERRED)
                .setPriority(NotificationCompat.PRIORITY_MIN)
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

    private int resolveFalconDrawableRes() {
        int res = getResources().getIdentifier("jewel_falcon_icon", "drawable", getPackageName());
        if (res == 0) {
            res = getResources().getIdentifier("falcon_mascot_transparent", "drawable", getPackageName());
        }
        if (res == 0) {
            res = getResources().getIdentifier("alshams_falcon_emblem", "drawable", getPackageName());
        }
        return res;
    }

    private void ensureOverlayAttached() {
        if (overlayRoot != null || windowManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            return;
        }

        int sizePx = dpToPx(64);
        int innerSizePx = dpToPx(46);
        int dragThresholdPx = dpToPx(18);

        FrameLayout container = new FrameLayout(this);
        container.setClipChildren(false);
        container.setClipToPadding(false);

        FrameLayout group = new FrameLayout(this);
        group.setClipChildren(false);
        group.setClipToPadding(false);

        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(Color.parseColor("#D90B2C2D"));
        bg.setStroke(dpToPx(1), Color.parseColor("#CCFBBF24"));
        FrameLayout coreDisc = new FrameLayout(this);
        coreDisc.setBackground(bg);
        FrameLayout.LayoutParams coreLp = new FrameLayout.LayoutParams(innerSizePx, innerSizePx, Gravity.CENTER);
        group.addView(coreDisc, coreLp);

        ImageView gearRing = new ImageView(this);
        int gearRes = getResources().getIdentifier("ic_alshams_gear_ring", "drawable", getPackageName());
        if (gearRes != 0) {
            gearRing.setImageResource(gearRes);
        }
        gearRing.setScaleType(ImageView.ScaleType.FIT_CENTER);
        FrameLayout.LayoutParams gearLp = new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER);
        group.addView(gearRing, gearLp);

        ImageView falconView = new ImageView(this);
        int falconRes = resolveFalconDrawableRes();
        if (falconRes != 0) {
            falconView.setImageResource(falconRes);
        }
        falconView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int iconPad = dpToPx(3);
        falconView.setPadding(iconPad, iconPad, iconPad, iconPad);
        FrameLayout.LayoutParams falconLp = new FrameLayout.LayoutParams(innerSizePx, innerSizePx, Gravity.CENTER);
        group.addView(falconView, falconLp);

        FrameLayout.LayoutParams groupLp = new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER);
        container.addView(group, groupLp);

        // Red circular notification count badge
        TextView badge = new TextView(this);
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setShape(GradientDrawable.RECTANGLE);
        badgeBg.setCornerRadius(dpToPx(10));
        badgeBg.setColor(Color.parseColor("#DC2626"));
        badgeBg.setStroke(dpToPx(1), Color.WHITE);
        badge.setBackground(badgeBg);
        badge.setTextColor(Color.WHITE);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        badge.setGravity(Gravity.CENTER);
        badge.setIncludeFontPadding(false);
        badge.setMinWidth(dpToPx(20));
        badge.setMinHeight(dpToPx(20));
        int badgeHPad = dpToPx(4);
        badge.setPadding(badgeHPad, dpToPx(1), badgeHPad, dpToPx(1));
        badge.setVisibility(View.GONE);
        FrameLayout.LayoutParams badgeLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                dpToPx(20),
                Gravity.TOP | Gravity.START
        );
        badgeLp.topMargin = dpToPx(1);
        badgeLp.setMarginStart(dpToPx(1));
        badgeLp.setMarginEnd(dpToPx(1));
        container.addView(badge, badgeLp);

        gearAnimator = ObjectAnimator.ofFloat(gearRing, View.ROTATION, 0f, 360f);
        gearAnimator.setDuration(18000L);
        gearAnimator.setRepeatCount(ValueAnimator.INFINITE);
        gearAnimator.setInterpolator(new LinearInterpolator());
        gearAnimator.start();

        DisplayMetrics dm = getResources().getDisplayMetrics();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        int defaultX = Math.max(0, dm.widthPixels - sizePx - dpToPx(10));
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
        isTuckedToEdge = false;

        container.setOnTouchListener(new View.OnTouchListener() {
            private int initialX;
            private int initialY;
            private float initialTouchX;
            private float initialTouchY;
            private boolean moved;
            private boolean wasTuckedOnDown;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        mainHandler.removeCallbacks(dimRunnable);
                        cancelEdgeAnimator();
                        wasTuckedOnDown = isTuckedToEdge;
                        group.animate().alpha(1.0f).setDuration(120).start();
                        if (badge.getVisibility() == View.VISIBLE) {
                            badge.animate().alpha(1.0f).setDuration(120).start();
                        }
                        if (isTuckedToEdge) {
                            untuckFromEdge();
                        }
                        initialX = overlayParams.x;
                        initialY = overlayParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - initialTouchX;
                        float dy = event.getRawY() - initialTouchY;
                        if (!moved && Math.hypot(dx, dy) > dragThresholdPx) {
                            moved = true;
                            removeRadialMenuOverlay();
                            showDismissTargetOverlay();
                        }
                        if (moved) {
                            DisplayMetrics currentDm = getResources().getDisplayMetrics();
                            overlayParams.x = Math.max(0, Math.min(initialX + Math.round(dx), Math.max(0, currentDm.widthPixels - sizePx)));
                            overlayParams.y = Math.max(dpToPx(24), Math.min(initialY + Math.round(dy), Math.max(dpToPx(24), currentDm.heightPixels - sizePx - dpToPx(20))));
                            if (windowManager != null && overlayRoot != null) {
                                windowManager.updateViewLayout(overlayRoot, overlayParams);
                            }
                            boolean overDismiss = isOverlayInsideDismissTarget(overlayParams.x, overlayParams.y, sizePx);
                            updateDismissTargetHover(overDismiss);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        boolean shouldDismiss = moved && isHoveringDismissTarget;
                        removeDismissTargetOverlay();
                        if (shouldDismiss) {
                            saveVisibilityMode(ShamsForegroundService.this, isShowInsideAppEnabled(ShamsForegroundService.this), false);
                            removeOverlayView();
                            try {
                                Toast.makeText(
                                        getApplicationContext(),
                                        "تم إخفاء الجوهرة العائمة — يمكنك إعادتها من الإعدادات والأذونات",
                                        Toast.LENGTH_SHORT
                                ).show();
                            } catch (Exception ignored) {
                            }
                            return true;
                        }
                        if (moved) {
                            prefs.edit()
                                    .putInt(KEY_POS_X, overlayParams.x)
                                    .putInt(KEY_POS_Y, overlayParams.y)
                                    .apply();
                            scheduleDim(IDLE_DELAY_MS);
                        } else {
                            // Single tap immediately opens the exact same 11-action circular radial hub!
                            if (wasTuckedOnDown) {
                                untuckFromEdge();
                            }
                            if (radialMenuRoot != null) {
                                removeRadialMenuOverlay();
                                scheduleDim(IDLE_DELAY_MS);
                            } else {
                                showRadialMenuOverlay();
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_CANCEL:
                        removeDismissTargetOverlay();
                        scheduleDim(IDLE_DELAY_MS);
                        return true;
                    default:
                        return false;
                }
            }
        });

        try {
            windowManager.addView(container, overlayParams);
            overlayRoot = container;
            iconGroup = group;
            badgeView = badge;
            loadPersistedSummary();
            updateBadgeView(currentBadgeCount);
            scheduleDim(IDLE_DELAY_MS);
        } catch (Exception ignored) {
            overlayRoot = null;
            iconGroup = null;
            badgeView = null;
        }
    }

    private void cancelEdgeAnimator() {
        if (edgeAnimator != null) {
            edgeAnimator.cancel();
            edgeAnimator = null;
        }
    }

    private void animateOverlayX(int targetX) {
        if (overlayRoot == null || overlayParams == null || windowManager == null) return;
        cancelEdgeAnimator();
        int startX = overlayParams.x;
        if (startX == targetX) return;
        edgeAnimator = ValueAnimator.ofInt(startX, targetX);
        edgeAnimator.setDuration(260L);
        edgeAnimator.setInterpolator(new DecelerateInterpolator());
        edgeAnimator.addUpdateListener(anim -> {
            if (overlayRoot == null || overlayParams == null || windowManager == null) return;
            overlayParams.x = (Integer) anim.getAnimatedValue();
            try {
                windowManager.updateViewLayout(overlayRoot, overlayParams);
            } catch (Exception ignored) {
            }
        });
        edgeAnimator.start();
    }

    private void tuckToNearestEdge() {
        if (overlayRoot == null || overlayParams == null || windowManager == null) return;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int sizePx = overlayParams.width;
        boolean goLeft = (overlayParams.x + sizePx / 2) < (dm.widthPixels / 2);
        isTuckedLeft = goLeft;
        isTuckedToEdge = true;
        // Ultra-slim Android Accessibility-style edge peek (~20% / ~13dp sliver visible)
        int targetX = goLeft
                ? -Math.round(sizePx * 0.80f)
                : (dm.widthPixels - Math.round(sizePx * 0.20f));

        if (badgeView != null && badgeView.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) badgeView.getLayoutParams();
            lp.gravity = Gravity.TOP | (goLeft ? Gravity.RIGHT : Gravity.LEFT);
            badgeView.setLayoutParams(lp);
        }

        animateOverlayX(targetX);
    }

    private void showDismissTargetOverlay() {
        if (dismissTargetRoot != null || windowManager == null) return;
        isHoveringDismissTarget = false;

        LinearLayout wrapper = new LinearLayout(this);
        wrapper.setOrientation(LinearLayout.VERTICAL);
        wrapper.setGravity(Gravity.CENTER_HORIZONTAL);
        wrapper.setClipChildren(false);
        wrapper.setClipToPadding(false);

        int circleSize = dpToPx(56);
        TextView circle = new TextView(this);
        GradientDrawable cBg = new GradientDrawable();
        cBg.setShape(GradientDrawable.OVAL);
        cBg.setColor(Color.parseColor("#CC0B2C2D"));
        cBg.setStroke(dpToPx(2), Color.parseColor("#CCFFFFFF"));
        circle.setBackground(cBg);
        circle.setText("✕");
        circle.setTextColor(Color.WHITE);
        circle.setTypeface(Typeface.DEFAULT_BOLD);
        circle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f);
        circle.setGravity(Gravity.CENTER);
        wrapper.addView(circle, new LinearLayout.LayoutParams(circleSize, circleSize));

        TextView label = new TextView(this);
        GradientDrawable lBg = new GradientDrawable();
        lBg.setShape(GradientDrawable.RECTANGLE);
        lBg.setCornerRadius(dpToPx(12));
        lBg.setColor(Color.parseColor("#E00B2C2D"));
        label.setBackground(lBg);
        label.setText("اسحب إلى ✕ للإخفاء");
        label.setTextColor(Color.parseColor("#F7F3EA"));
        label.setTypeface(Typeface.DEFAULT_BOLD);
        label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        label.setPadding(dpToPx(10), dpToPx(3), dpToPx(10), dpToPx(3));
        LinearLayout.LayoutParams lLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lLp.topMargin = dpToPx(6);
        wrapper.addView(label, lLp);

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                layoutType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        params.y = dpToPx(28);

        try {
            windowManager.addView(wrapper, params);
            dismissTargetRoot = wrapper;
            dismissCircleView = circle;
            dismissLabelView = label;
        } catch (Exception ignored) {
            dismissTargetRoot = null;
            dismissCircleView = null;
            dismissLabelView = null;
        }
    }

    private boolean isOverlayInsideDismissTarget(int overlayX, int overlayY, int sizePx) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        float jewelCenterX = overlayX + (sizePx / 2f);
        float jewelCenterY = overlayY + (sizePx / 2f);
        float targetCenterX = dm.widthPixels / 2f;
        float targetCenterY = dm.heightPixels - dpToPx(72);
        return Math.hypot(jewelCenterX - targetCenterX, jewelCenterY - targetCenterY) <= dpToPx(68);
    }

    private void updateDismissTargetHover(boolean hovering) {
        if (isHoveringDismissTarget == hovering) return;
        isHoveringDismissTarget = hovering;
        if (dismissCircleView != null) {
            GradientDrawable cBg = new GradientDrawable();
            cBg.setShape(GradientDrawable.OVAL);
            cBg.setColor(Color.parseColor(hovering ? "#EBDC2626" : "#CC0B2C2D"));
            cBg.setStroke(dpToPx(2), hovering ? Color.WHITE : Color.parseColor("#CCFFFFFF"));
            dismissCircleView.setBackground(cBg);
            dismissCircleView.animate()
                    .scaleX(hovering ? 1.22f : 1.0f)
                    .scaleY(hovering ? 1.22f : 1.0f)
                    .setDuration(120)
                    .start();
        }
        if (dismissLabelView != null) {
            GradientDrawable lBg = new GradientDrawable();
            lBg.setShape(GradientDrawable.RECTANGLE);
            lBg.setCornerRadius(dpToPx(12));
            lBg.setColor(Color.parseColor(hovering ? "#EBDC2626" : "#E00B2C2D"));
            dismissLabelView.setBackground(lBg);
            dismissLabelView.setText(hovering ? "أفلت لإخفاء الجوهرة" : "اسحب إلى ✕ للإخفاء");
        }
        if (iconGroup != null) {
            iconGroup.animate()
                    .scaleX(hovering ? 0.86f : 1.0f)
                    .scaleY(hovering ? 0.86f : 1.0f)
                    .setDuration(120)
                    .start();
        }
    }

    private void removeDismissTargetOverlay() {
        isHoveringDismissTarget = false;
        if (iconGroup != null) {
            iconGroup.animate().scaleX(1.0f).scaleY(1.0f).setDuration(100).start();
        }
        if (dismissTargetRoot != null && windowManager != null) {
            try {
                windowManager.removeView(dismissTargetRoot);
            } catch (Exception ignored) {
            }
        }
        dismissTargetRoot = null;
        dismissCircleView = null;
        dismissLabelView = null;
    }

    private void untuckFromEdge() {
        if (overlayRoot == null || overlayParams == null || windowManager == null) return;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int sizePx = overlayParams.width;
        int targetX = isTuckedLeft
                ? dpToPx(8)
                : Math.max(dpToPx(8), dm.widthPixels - sizePx - dpToPx(8));
        isTuckedToEdge = false;
        animateOverlayX(targetX);
    }

    /**
     * Exact same 11-action Circular Radial Hub as the in-app AlShamsJewel.tsx!
     * Opens over any app on single tap, displays all 11 circular buttons with live red badges,
     * and launches directly into the chosen section on tap.
     */
    private void showRadialMenuOverlay() {
        if (windowManager == null || overlayParams == null) return;
        removeRadialMenuOverlay();
        mainHandler.removeCallbacks(dimRunnable);

        if (overlayRoot != null) {
            overlayRoot.setVisibility(View.INVISIBLE);
        }

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int vpW = dm.widthPixels;
        int vpH = dm.heightPixels;
        int radiusPx = dpToPx(vpW < dpToPx(400) ? 120 : 134);
        int safeMargin = radiusPx + dpToPx(46);

        int rawCenterX = overlayParams.x + overlayParams.width / 2;
        int rawCenterY = overlayParams.y + overlayParams.height / 2;
        int centerX = Math.min(Math.max(rawCenterX, safeMargin), Math.max(safeMargin, vpW - safeMargin));
        int centerY = Math.min(Math.max(rawCenterY, safeMargin + dpToPx(16)), Math.max(safeMargin + dpToPx(16), vpH - safeMargin - dpToPx(24)));

        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(Color.parseColor("#99061518"));
        backdrop.setClipChildren(false);
        backdrop.setClipToPadding(false);
        backdrop.setOnClickListener(v -> {
            removeRadialMenuOverlay();
            scheduleDim(IDLE_DELAY_MS);
        });

        RadialItemSpec[] items = new RadialItemSpec[] {
                new RadialItemSpec("notifications", "الإشعارات", "\uD83D\uDD14", "#D97706", "#FDE68A", "#FFFFFF", generalCount + publicMarketCount),
                new RadialItemSpec("shamousa", "شموسة", "\u2600", "#FFFBEB", "#FBBF24", "#92400E", 0),
                new RadialItemSpec("falcon", "صقر", "\uD83E\uDD85", "#0B2C2D", "#38BDF8", "#FFFFFF", 0),
                new RadialItemSpec("store_orders", "الطلبات", "\uD83D\uDECD", "#047857", "#6EE7B7", "#FFFFFF", privateStoreCount),
                new RadialItemSpec("admin_messages", "الأدمن", "\u2709", "#BE123C", "#FDA4AF", "#FFFFFF", adminMessagesCount),
                new RadialItemSpec("family", "العيلة", "\uD83D\uDC65", "#0F766E", "#5EEAD4", "#FFFFFF", familyMessagesCount),
                new RadialItemSpec("customers", "عملائي", "\uD83D\uDC64", "#4338CA", "#A5B4FC", "#FFFFFF", 0),
                new RadialItemSpec("quick_product", "منتج سريع", "\u2795", "#C2410C", "#FCD34D", "#FFFFFF", 0),
                new RadialItemSpec("add_workshop", "ورشة", "\uD83C\uDFEA", "#0E7490", "#67E8F9", "#FFFFFF", 0),
                new RadialItemSpec("account_settings", "صفحتي", "\uD83D\uDC64", "#334155", "#CBD5E1", "#FFFFFF", 0),
        };

        int itemW = dpToPx(82);
        int itemH = dpToPx(68);
        int circlePx = dpToPx(44);

        for (int i = 0; i < items.length; i++) {
            final RadialItemSpec item = items[i];
            double angleDeg = -90.0 + (360.0 / items.length) * i;
            double angleRad = Math.toRadians(angleDeg);
            int ix = (int) Math.round(centerX + Math.cos(angleRad) * radiusPx - itemW / 2.0);
            int iy = (int) Math.round(centerY + Math.sin(angleRad) * radiusPx - itemH / 2.0);

            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setClipChildren(false);
            cell.setClipToPadding(false);

            FrameLayout circleWrap = new FrameLayout(this);
            circleWrap.setClipChildren(false);
            circleWrap.setClipToPadding(false);

            GradientDrawable cBg = new GradientDrawable();
            cBg.setShape(GradientDrawable.OVAL);
            cBg.setColor(Color.parseColor(item.bgHex));
            cBg.setStroke(dpToPx(1), Color.parseColor(item.borderHex));

            int realDrawableRes = 0;
            if ("shamousa".equals(item.actionId)) {
                realDrawableRes = getResources().getIdentifier("jewel_shamosa_search_icon", "drawable", getPackageName());
                if (realDrawableRes == 0) {
                    realDrawableRes = getResources().getIdentifier("shamousa_mascot_transparent", "drawable", getPackageName());
                }
            } else if ("falcon".equals(item.actionId)) {
                realDrawableRes = getResources().getIdentifier("jewel_falcon_search_icon", "drawable", getPackageName());
                if (realDrawableRes == 0) {
                    realDrawableRes = getResources().getIdentifier("falcon_mascot_transparent", "drawable", getPackageName());
                }
            }

            if (realDrawableRes != 0) {
                ImageView iconImg = new ImageView(this);
                iconImg.setBackground(cBg);
                iconImg.setImageResource(realDrawableRes);
                iconImg.setScaleType(ImageView.ScaleType.FIT_CENTER);
                int pad = dpToPx(2);
                iconImg.setPadding(pad, pad, pad, pad);
                circleWrap.addView(iconImg, new FrameLayout.LayoutParams(circlePx, circlePx, Gravity.CENTER));
            } else {
                TextView iconCircle = new TextView(this);
                iconCircle.setBackground(cBg);
                iconCircle.setText(item.glyph);
                iconCircle.setTextColor(Color.parseColor(item.textHex));
                iconCircle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
                iconCircle.setGravity(Gravity.CENTER);
                circleWrap.addView(iconCircle, new FrameLayout.LayoutParams(circlePx, circlePx, Gravity.CENTER));
            }

            if (item.badgeCount > 0) {
                TextView itemBadge = new TextView(this);
                GradientDrawable bBg = new GradientDrawable();
                bBg.setShape(GradientDrawable.RECTANGLE);
                bBg.setCornerRadius(dpToPx(9));
                bBg.setColor(Color.parseColor("#E11D48"));
                bBg.setStroke(dpToPx(1), Color.WHITE);
                itemBadge.setBackground(bBg);
                itemBadge.setText(formatBadgeText(item.badgeCount));
                itemBadge.setTextColor(Color.WHITE);
                itemBadge.setTypeface(Typeface.DEFAULT_BOLD);
                itemBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9f);
                itemBadge.setGravity(Gravity.CENTER);
                itemBadge.setIncludeFontPadding(false);
                itemBadge.setMinWidth(dpToPx(18));
                itemBadge.setMinHeight(dpToPx(18));
                itemBadge.setPadding(dpToPx(3), 0, dpToPx(3), 0);
                FrameLayout.LayoutParams bLp = new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        dpToPx(18),
                        Gravity.TOP | Gravity.END
                );
                circleWrap.addView(itemBadge, bLp);
            }

            cell.addView(circleWrap, new LinearLayout.LayoutParams(circlePx + dpToPx(6), circlePx + dpToPx(2)));

            TextView labelTv = new TextView(this);
            GradientDrawable lBg = new GradientDrawable();
            lBg.setShape(GradientDrawable.RECTANGLE);
            lBg.setCornerRadius(dpToPx(6));
            lBg.setColor(Color.parseColor("#F00B2C2D"));
            lBg.setStroke(dpToPx(1), Color.parseColor("#55FBBF24"));
            labelTv.setBackground(lBg);
            labelTv.setText(item.shortLabel);
            labelTv.setTextColor(Color.parseColor("#F7F3EA"));
            labelTv.setTypeface(Typeface.DEFAULT_BOLD);
            labelTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
            labelTv.setGravity(Gravity.CENTER);
            labelTv.setPadding(dpToPx(6), dpToPx(1), dpToPx(6), dpToPx(1));
            labelTv.setSingleLine(true);
            LinearLayout.LayoutParams lLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            lLp.topMargin = dpToPx(2);
            cell.addView(labelTv, lLp);

            cell.setOnClickListener(v -> {
                removeRadialMenuOverlay();
                openAppWithJewelMenu(item.actionId);
            });

            FrameLayout.LayoutParams cellLp = new FrameLayout.LayoutParams(itemW, itemH);
            cellLp.gravity = Gravity.TOP | Gravity.LEFT;
            cellLp.leftMargin = ix;
            cellLp.topMargin = iy;
            backdrop.addView(cell, cellLp);
        }

        // Exact same Center Close Hub (68dp dark-teal circle + gold border + rotating gear + new Falcon icon + X)
        int hubSizePx = dpToPx(70);
        FrameLayout centerHub = new FrameLayout(this);
        centerHub.setClipChildren(false);
        centerHub.setClipToPadding(false);

        GradientDrawable hubBg = new GradientDrawable();
        hubBg.setShape(GradientDrawable.OVAL);
        hubBg.setColor(Color.parseColor("#F20B2C2D"));
        hubBg.setStroke(dpToPx(2), Color.parseColor("#FBBF24"));
        centerHub.setBackground(hubBg);

        ImageView hubGear = new ImageView(this);
        int gearRes = getResources().getIdentifier("ic_alshams_gear_ring", "drawable", getPackageName());
        if (gearRes != 0) {
            hubGear.setImageResource(gearRes);
        }
        hubGear.setScaleType(ImageView.ScaleType.FIT_CENTER);
        centerHub.addView(hubGear, new FrameLayout.LayoutParams(hubSizePx, hubSizePx, Gravity.CENTER));

        radialGearAnimator = ObjectAnimator.ofFloat(hubGear, View.ROTATION, 0f, 360f);
        radialGearAnimator.setDuration(18000L);
        radialGearAnimator.setRepeatCount(ValueAnimator.INFINITE);
        radialGearAnimator.setInterpolator(new LinearInterpolator());
        radialGearAnimator.start();

        ImageView hubFalcon = new ImageView(this);
        int falconRes = resolveFalconDrawableRes();
        if (falconRes != 0) {
            hubFalcon.setImageResource(falconRes);
        }
        hubFalcon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int hubFalconSize = dpToPx(44);
        centerHub.addView(hubFalcon, new FrameLayout.LayoutParams(hubFalconSize, hubFalconSize, Gravity.CENTER));

        TextView closeX = new TextView(this);
        GradientDrawable xBg = new GradientDrawable();
        xBg.setShape(GradientDrawable.OVAL);
        xBg.setColor(Color.parseColor("#0B2C2D"));
        xBg.setStroke(dpToPx(1), Color.parseColor("#FBBF24"));
        closeX.setBackground(xBg);
        closeX.setText("✕");
        closeX.setTextColor(Color.parseColor("#FBBF24"));
        closeX.setTypeface(Typeface.DEFAULT_BOLD);
        closeX.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        closeX.setGravity(Gravity.CENTER);
        int xSize = dpToPx(20);
        FrameLayout.LayoutParams xLp = new FrameLayout.LayoutParams(xSize, xSize, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        xLp.bottomMargin = -dpToPx(6);
        centerHub.addView(closeX, xLp);

        centerHub.setOnClickListener(v -> {
            removeRadialMenuOverlay();
            scheduleDim(IDLE_DELAY_MS);
        });

        FrameLayout.LayoutParams hubLp = new FrameLayout.LayoutParams(hubSizePx, hubSizePx);
        hubLp.gravity = Gravity.TOP | Gravity.LEFT;
        hubLp.leftMargin = centerX - hubSizePx / 2;
        hubLp.topMargin = centerY - hubSizePx / 2;
        backdrop.addView(centerHub, hubLp);

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        WindowManager.LayoutParams menuParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                layoutType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        menuParams.gravity = Gravity.TOP | Gravity.START;

        try {
            windowManager.addView(backdrop, menuParams);
            radialMenuRoot = backdrop;
        } catch (Exception ignored) {
            radialMenuRoot = null;
            if (overlayRoot != null) {
                overlayRoot.setVisibility(View.VISIBLE);
            }
        }
    }

    private void removeRadialMenuOverlay() {
        if (radialGearAnimator != null) {
            radialGearAnimator.cancel();
            radialGearAnimator = null;
        }
        if (radialMenuRoot != null && windowManager != null) {
            try {
                windowManager.removeView(radialMenuRoot);
            } catch (Exception ignored) {
            }
            radialMenuRoot = null;
        }
        if (overlayRoot != null) {
            overlayRoot.setVisibility(View.VISIBLE);
        }
    }

    private void updateBadgeView(int count) {
        if (badgeView == null) return;
        if (count <= 0) {
            badgeView.setVisibility(View.GONE);
            badgeView.setText("");
        } else {
            badgeView.setText(formatBadgeText(count));
            badgeView.setVisibility(View.VISIBLE);
            boolean isCurrentlyIdle = iconGroup != null && iconGroup.getAlpha() < 0.6f;
            badgeView.setAlpha(isCurrentlyIdle ? BADGE_IDLE_ALPHA : 1.0f);
        }
    }

    private void scheduleDim(long delayMs) {
        mainHandler.removeCallbacks(dimRunnable);
        mainHandler.postDelayed(dimRunnable, delayMs);
    }

    private void openAppWithJewelMenu(@Nullable String targetAction) {
        ShamsNativePlugin.markOpenMenuRequested(targetAction);
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        intent.putExtra(MainActivity.EXTRA_OPEN_JEWEL_MENU, true);
        if (targetAction != null && !targetAction.isEmpty()) {
            intent.putExtra(MainActivity.EXTRA_JEWEL_ACTION, targetAction);
        }
        startActivity(intent);
    }

    private void removeOverlayView() {
        mainHandler.removeCallbacks(dimRunnable);
        cancelEdgeAnimator();
        removeRadialMenuOverlay();
        removeDismissTargetOverlay();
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
        iconGroup = null;
        badgeView = null;
        isTuckedToEdge = false;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        APP_IN_FOREGROUND = false;
        if (!stoppedByUser) {
            refreshOverlayVisibilityForCurrentState();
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
