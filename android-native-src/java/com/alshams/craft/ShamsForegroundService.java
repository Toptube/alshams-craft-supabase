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
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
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

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Single Unified Foreground Service for Al-Shamsawya (mediaPlayback|specialUse).
 * Carries BOTH:
 *  1) System-wide floating Al-Shamsawya Jewel (new transparent Falcon icon + rotating gear ring,
 *     smooth edge-peek idle tucking, persisted drag position, and floating categorized notification strip
 *     that stays over other apps without forcing the user into the app)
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
    private ValueAnimator edgeAnimator;

    // Floating notification strip (shown over other apps when tapping Jewel — does NOT force entering the app)
    private LinearLayout floatingBarRoot;
    private WindowManager.LayoutParams floatingBarParams;
    private TextView previewTitleView;
    private TextView previewBodyView;
    private TextView previewActionBtn;
    private LinearLayout previewCard;
    private String selectedCategoryKey = "all";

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
    private int lastUntuckedX = 0;
    private long lastSoundPlayedAt = 0L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable dimRunnable = () -> {
        if (floatingBarRoot != null) {
            return; // Keep awake while floating notification strip is expanded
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
                if (floatingBarRoot != null) {
                    showFloatingNotificationBar();
                }
                if (currentBadgeCount > previousCount && !APP_IN_FOREGROUND) {
                    notifyIncomingBackgroundAlert();
                }
            });
        } else {
            refreshOverlayVisibilityForCurrentState();
        }

        ShamsKeepAliveReceiver.schedulePeriodic(this);
        return START_STICKY;
    }

    /**
     * Native WindowManager overlay is displayed ONLY when the app is in the background/closed
     * AND the user enabled "إظهار جوهرة الشمساوية خارج التطبيق (بعد الإغلاق)".
     * Inside the app, AlShamsJewel.tsx manages in-app visibility via "إظهار داخل التطبيق",
     * preventing duplicate overlapping jewels.
     */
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

        // New user-provided transparent Falcon PNG icon (image asset only)
        ImageView falconView = new ImageView(this);
        int falconRes = getResources().getIdentifier("jewel_falcon_icon", "drawable", getPackageName());
        if (falconRes == 0) {
            falconRes = getResources().getIdentifier("falcon_mascot_transparent", "drawable", getPackageName());
        }
        if (falconRes == 0) {
            falconRes = getResources().getIdentifier("alshams_falcon_emblem", "drawable", getPackageName());
        }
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

        // Red circular notification count badge (always legible & peeking cleanly when tucked)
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
        lastUntuckedX = overlayParams.x;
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
                        int dx = Math.round(event.getRawX() - initialTouchX);
                        int dy = Math.round(event.getRawY() - initialTouchY);
                        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                            moved = true;
                            removeFloatingBar();
                        }
                        DisplayMetrics currentDm = getResources().getDisplayMetrics();
                        overlayParams.x = Math.max(0, Math.min(initialX + dx, Math.max(0, currentDm.widthPixels - sizePx)));
                        overlayParams.y = Math.max(dpToPx(24), Math.min(initialY + dy, Math.max(dpToPx(24), currentDm.heightPixels - sizePx - dpToPx(32))));
                        lastUntuckedX = overlayParams.x;
                        if (windowManager != null && overlayRoot != null) {
                            windowManager.updateViewLayout(overlayRoot, overlayParams);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (moved) {
                            lastUntuckedX = overlayParams.x;
                            prefs.edit()
                                    .putInt(KEY_POS_X, overlayParams.x)
                                    .putInt(KEY_POS_Y, overlayParams.y)
                                    .apply();
                            scheduleDim(IDLE_DELAY_MS);
                        } else {
                            // Tap toggles floating categorized notification strip right over current app!
                            if (floatingBarRoot != null) {
                                removeFloatingBar();
                                scheduleDim(IDLE_DELAY_MS);
                            } else {
                                if (wasTuckedOnDown) {
                                    untuckFromEdge();
                                }
                                showFloatingNotificationBar();
                            }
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
        edgeAnimator.setDuration(280L);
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
        int targetX = goLeft
                ? -Math.round(sizePx * 0.62f)
                : (dm.widthPixels - Math.round(sizePx * 0.38f));

        // Position unread badge on the visible inner side so it peeks clearly from screen edge
        if (badgeView != null && badgeView.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) badgeView.getLayoutParams();
            lp.gravity = Gravity.TOP | (goLeft ? Gravity.RIGHT : Gravity.LEFT);
            badgeView.setLayoutParams(lp);
        }

        animateOverlayX(targetX);
    }

    private void untuckFromEdge() {
        if (overlayRoot == null || overlayParams == null || windowManager == null) return;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int sizePx = overlayParams.width;
        int targetX = isTuckedLeft
                ? dpToPx(8)
                : Math.max(dpToPx(8), dm.widthPixels - sizePx - dpToPx(8));
        isTuckedToEdge = false;
        lastUntuckedX = targetX;
        animateOverlayX(targetX);
    }

    private void showFloatingNotificationBar() {
        if (windowManager == null || overlayParams == null) return;
        removeFloatingBar();
        mainHandler.removeCallbacks(dimRunnable);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int barWidth = Math.min(dpToPx(326), Math.max(dpToPx(260), dm.widthPixels - dpToPx(24)));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        GradientDrawable rootBg = new GradientDrawable();
        rootBg.setShape(GradientDrawable.RECTANGLE);
        rootBg.setCornerRadius(dpToPx(18));
        rootBg.setColor(Color.parseColor("#F50B2C2D"));
        rootBg.setStroke(dpToPx(1), Color.parseColor("#CCFBBF24"));
        root.setBackground(rootBg);
        int pad = dpToPx(10);
        root.setPadding(pad, pad, pad, pad);

        // Header row: Brand title + close button
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView titleTv = new TextView(this);
        titleTv.setText("إشعارات الشمساوية العايمة");
        titleTv.setTextColor(Color.parseColor("#FBBF24"));
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
        );
        headerRow.addView(titleTv, titleLp);

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#E2E8F0"));
        closeBtn.setTypeface(Typeface.DEFAULT_BOLD);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        closeBtn.setGravity(Gravity.CENTER);
        closeBtn.setPadding(dpToPx(8), dpToPx(2), dpToPx(8), dpToPx(2));
        closeBtn.setOnClickListener(v -> {
            removeFloatingBar();
            scheduleDim(IDLE_DELAY_MS);
        });
        headerRow.addView(closeBtn);
        root.addView(headerRow);

        // Row of floating category icons with individual live badges
        LinearLayout iconsRow = new LinearLayout(this);
        iconsRow.setOrientation(LinearLayout.HORIZONTAL);
        iconsRow.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        rowLp.topMargin = dpToPx(8);
        root.addView(iconsRow, rowLp);

        iconsRow.addView(buildCategoryChip("private_store", "\uD83C\uDFEA", "متجري", privateStoreCount, "#047857", "store_orders"));
        iconsRow.addView(buildCategoryChip("public_market", "\uD83D\uDECD", "السوق", publicMarketCount, "#D97706", "notifications"));
        iconsRow.addView(buildCategoryChip("admin_messages", "\u2709", "الأدمن", adminMessagesCount, "#BE123C", "admin_messages"));
        iconsRow.addView(buildCategoryChip("family_messages", "\uD83D\uDC65", "العيلة", familyMessagesCount, "#0F766E", "family"));
        iconsRow.addView(buildCategoryChip("general", "\uD83D\uDD14", "عامة", generalCount, "#C2410C", "notifications"));
        iconsRow.addView(buildOpenAppChip());

        // Floating inline preview panel (stays floating over other apps — NO forced app entry)
        previewCard = new LinearLayout(this);
        previewCard.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setShape(GradientDrawable.RECTANGLE);
        cardBg.setCornerRadius(dpToPx(12));
        cardBg.setColor(Color.parseColor("#CC113D3F"));
        cardBg.setStroke(dpToPx(1), Color.parseColor("#55FBBF24"));
        previewCard.setBackground(cardBg);
        previewCard.setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8));
        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        cardLp.topMargin = dpToPx(8);

        previewTitleView = new TextView(this);
        previewTitleView.setTextColor(Color.WHITE);
        previewTitleView.setTypeface(Typeface.DEFAULT_BOLD);
        previewTitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        previewTitleView.setMaxLines(2);
        previewTitleView.setEllipsize(TextUtils.TruncateAt.END);
        previewCard.addView(previewTitleView);

        previewBodyView = new TextView(this);
        previewBodyView.setTextColor(Color.parseColor("#E2E8F0"));
        previewBodyView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        previewBodyView.setMaxLines(3);
        previewBodyView.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams bodyLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        bodyLp.topMargin = dpToPx(3);
        previewCard.addView(previewBodyView, bodyLp);

        previewActionBtn = new TextView(this);
        GradientDrawable actBg = new GradientDrawable();
        actBg.setShape(GradientDrawable.RECTANGLE);
        actBg.setCornerRadius(dpToPx(8));
        actBg.setColor(Color.parseColor("#EA580C"));
        previewActionBtn.setBackground(actBg);
        previewActionBtn.setTextColor(Color.WHITE);
        previewActionBtn.setTypeface(Typeface.DEFAULT_BOLD);
        previewActionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        previewActionBtn.setPadding(dpToPx(10), dpToPx(5), dpToPx(10), dpToPx(5));
        previewActionBtn.setText("فتح في الشمساوية");
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        actLp.topMargin = dpToPx(7);
        actLp.gravity = Gravity.END;
        previewCard.addView(previewActionBtn, actLp);

        root.addView(previewCard, cardLp);

        // Select initial category preview
        if ("all".equals(selectedCategoryKey)) {
            if (privateStoreCount > 0) selectedCategoryKey = "private_store";
            else if (adminMessagesCount > 0) selectedCategoryKey = "admin_messages";
            else if (familyMessagesCount > 0) selectedCategoryKey = "family_messages";
            else if (publicMarketCount > 0) selectedCategoryKey = "public_market";
            else selectedCategoryKey = "general";
        }
        updateFloatingPreviewForCategory(selectedCategoryKey);

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        floatingBarParams = new WindowManager.LayoutParams(
                barWidth,
                WindowManager.LayoutParams.WRAP_CONTENT,
                layoutType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        floatingBarParams.gravity = Gravity.TOP | Gravity.START;
        floatingBarParams.x = Math.max(dpToPx(12), (dm.widthPixels - barWidth) / 2);

        int jewelY = overlayParams.y;
        int jewelH = overlayParams.height;
        int estimatedBarHeight = dpToPx(205);
        if (jewelY + jewelH + estimatedBarHeight + dpToPx(20) < dm.heightPixels) {
            floatingBarParams.y = jewelY + jewelH + dpToPx(8);
        } else {
            floatingBarParams.y = Math.max(dpToPx(36), jewelY - estimatedBarHeight - dpToPx(8));
        }

        root.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_OUTSIDE) {
                removeFloatingBar();
                scheduleDim(IDLE_DELAY_MS);
                return true;
            }
            return false;
        });

        try {
            windowManager.addView(root, floatingBarParams);
            floatingBarRoot = root;
        } catch (Exception ignored) {
            floatingBarRoot = null;
        }
    }

    private View buildCategoryChip(
            String categoryKey,
            String glyph,
            String label,
            int count,
            String accentHex,
            String appActionId
    ) {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout.LayoutParams wrapLp = new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
        );
        wrap.setLayoutParams(wrapLp);

        FrameLayout iconFrame = new FrameLayout(this);
        int circlePx = dpToPx(40);
        FrameLayout.LayoutParams frameLp = new FrameLayout.LayoutParams(circlePx, circlePx);
        iconFrame.setLayoutParams(frameLp);

        TextView circle = new TextView(this);
        GradientDrawable cBg = new GradientDrawable();
        cBg.setShape(GradientDrawable.OVAL);
        cBg.setColor(Color.parseColor(accentHex));
        cBg.setStroke(dpToPx(1), Color.parseColor("#99FBBF24"));
        circle.setBackground(cBg);
        circle.setText(glyph);
        circle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        circle.setGravity(Gravity.CENTER);
        iconFrame.addView(circle, new FrameLayout.LayoutParams(circlePx, circlePx, Gravity.CENTER));

        if (count > 0) {
            TextView b = new TextView(this);
            GradientDrawable bBg = new GradientDrawable();
            bBg.setShape(GradientDrawable.RECTANGLE);
            bBg.setCornerRadius(dpToPx(8));
            bBg.setColor(Color.parseColor("#DC2626"));
            bBg.setStroke(dpToPx(1), Color.WHITE);
            b.setBackground(bBg);
            b.setText(formatBadgeText(count));
            b.setTextColor(Color.WHITE);
            b.setTypeface(Typeface.DEFAULT_BOLD);
            b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9f);
            b.setGravity(Gravity.CENTER);
            b.setIncludeFontPadding(false);
            b.setMinWidth(dpToPx(16));
            b.setMinHeight(dpToPx(16));
            b.setPadding(dpToPx(3), 0, dpToPx(3), 0);
            FrameLayout.LayoutParams bLp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    dpToPx(16),
                    Gravity.TOP | Gravity.END
            );
            iconFrame.addView(b, bLp);
        }

        wrap.addView(iconFrame);

        TextView lbl = new TextView(this);
        lbl.setText(label);
        lbl.setTextColor(Color.parseColor("#F7F3EA"));
        lbl.setTypeface(Typeface.DEFAULT_BOLD);
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        lbl.setGravity(Gravity.CENTER);
        lbl.setMaxLines(1);
        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lblLp.topMargin = dpToPx(3);
        wrap.addView(lbl, lblLp);

        wrap.setOnClickListener(v -> {
            selectedCategoryKey = categoryKey;
            updateFloatingPreviewForCategory(categoryKey);
            if (previewActionBtn != null) {
                previewActionBtn.setOnClickListener(btn -> {
                    removeFloatingBar();
                    openAppWithJewelMenu(appActionId);
                });
            }
        });

        return wrap;
    }

    private View buildOpenAppChip() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout.LayoutParams wrapLp = new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
        );
        wrap.setLayoutParams(wrapLp);

        int circlePx = dpToPx(40);
        TextView circle = new TextView(this);
        GradientDrawable cBg = new GradientDrawable();
        cBg.setShape(GradientDrawable.OVAL);
        cBg.setColor(Color.parseColor("#1E3A8A"));
        cBg.setStroke(dpToPx(1), Color.parseColor("#FBBF24"));
        circle.setBackground(cBg);
        circle.setText("\u2197");
        circle.setTextColor(Color.parseColor("#FBBF24"));
        circle.setTypeface(Typeface.DEFAULT_BOLD);
        circle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        circle.setGravity(Gravity.CENTER);
        wrap.addView(circle, new LinearLayout.LayoutParams(circlePx, circlePx));

        TextView lbl = new TextView(this);
        lbl.setText("التطبيق");
        lbl.setTextColor(Color.parseColor("#FBBF24"));
        lbl.setTypeface(Typeface.DEFAULT_BOLD);
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        lbl.setGravity(Gravity.CENTER);
        lbl.setMaxLines(1);
        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lblLp.topMargin = dpToPx(3);
        wrap.addView(lbl, lblLp);

        wrap.setOnClickListener(v -> {
            removeFloatingBar();
            openAppWithJewelMenu(null);
        });

        return wrap;
    }

    private void updateFloatingPreviewForCategory(String categoryKey) {
        if (previewTitleView == null || previewBodyView == null || previewActionBtn == null) return;

        String title;
        String body;
        String actionId;

        if ("private_store".equals(categoryKey)) {
            actionId = "store_orders";
            title = "المتجر الخاص والطلبات (" + formatBadgeText(privateStoreCount) + ")";
            if (privateStoreCount > 0 && "private_store".equals(latestCategory) && !latestTitle.isEmpty()) {
                body = latestTitle + (latestBody.isEmpty() ? "" : " — " + latestBody);
            } else if (privateStoreCount > 0) {
                body = "لديك " + formatBadgeText(privateStoreCount) + " طلب/إشعار جديد في متجرك الخاص.";
            } else {
                body = "لا توجد طلبات غير مقروءة في متجرك الخاص حالياً.";
            }
        } else if ("public_market".equals(categoryKey)) {
            actionId = "notifications";
            title = "السوق العام للشمساوية (" + formatBadgeText(publicMarketCount) + ")";
            if (publicMarketCount > 0 && "public_market".equals(latestCategory) && !latestTitle.isEmpty()) {
                body = latestTitle + (latestBody.isEmpty() ? "" : " — " + latestBody);
            } else if (publicMarketCount > 0) {
                body = "لديك " + formatBadgeText(publicMarketCount) + " تنبيه جديد من السوق العام.";
            } else {
                body = "لا توجد إشعارات جديدة من السوق العام حالياً.";
            }
        } else if ("admin_messages".equals(categoryKey)) {
            actionId = "admin_messages";
            title = "رسايل السوبر أدمن (" + formatBadgeText(adminMessagesCount) + ")";
            if (adminMessagesCount > 0 && "admin_messages".equals(latestCategory) && !latestTitle.isEmpty()) {
                body = latestTitle + (latestBody.isEmpty() ? "" : " — " + latestBody);
            } else if (adminMessagesCount > 0) {
                body = "لديك " + formatBadgeText(adminMessagesCount) + " رسالة غير مقروءة من الإدارة.";
            } else {
                body = "لا توجد رسائل جديدة من الإدارة حالياً.";
            }
        } else if ("family_messages".equals(categoryKey)) {
            actionId = "family";
            title = "عيلة الشمساوية (" + formatBadgeText(familyMessagesCount) + ")";
            if (familyMessagesCount > 0) {
                body = "لديك " + formatBadgeText(familyMessagesCount) + " رسالة جديدة في شات عيلة الشمساوية.";
            } else {
                body = "لا توجد رسائل غير مقروءة في شات العيلة حالياً.";
            }
        } else {
            actionId = "notifications";
            title = "الإشعارات العامة (" + formatBadgeText(generalCount) + ")";
            if (currentBadgeCount > 0 && !latestTitle.isEmpty()) {
                body = latestTitle + (latestBody.isEmpty() ? "" : " — " + latestBody);
            } else if (generalCount > 0) {
                body = "لديك " + formatBadgeText(generalCount) + " إشعار غير مقروء في النظام.";
            } else {
                body = "كل إشعاراتك مقروءة ومحدّثة.";
            }
        }

        previewTitleView.setText(title);
        previewBodyView.setText(body);
        previewActionBtn.setOnClickListener(btn -> {
            removeFloatingBar();
            openAppWithJewelMenu(actionId);
        });
    }

    private void removeFloatingBar() {
        if (floatingBarRoot != null && windowManager != null) {
            try {
                windowManager.removeView(floatingBarRoot);
            } catch (Exception ignored) {
            }
            floatingBarRoot = null;
            floatingBarParams = null;
            previewCard = null;
            previewTitleView = null;
            previewBodyView = null;
            previewActionBtn = null;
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
        removeFloatingBar();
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
