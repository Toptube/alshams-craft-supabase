package com.alshams.craft;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Capacitor Native Bridge for Al-Shamsawya:
 * - Staged runtime permissions (POST_NOTIFICATIONS, SYSTEM_ALERT_WINDOW, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
 * - Exposes Build.MANUFACTURER / BRAND / MODEL for OEM Keep-Alive guide
 * - Controls the single ShamsForegroundService & system-wide floating Jewel
 * - Syncs Jewel visibility preferences (inside/outside app) and categorized notification summary
 */
@CapacitorPlugin(
        name = "ShamsNative",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class ShamsNativePlugin extends Plugin {

    private static final AtomicBoolean PENDING_OPEN_JEWEL = new AtomicBoolean(false);
    private static volatile String pendingTargetAction = "";
    private static volatile ShamsNativePlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void markOpenMenuRequested() {
        markOpenMenuRequested(null);
    }

    public static void markOpenMenuRequested(String targetAction) {
        pendingTargetAction = targetAction != null ? targetAction : "";
        PENDING_OPEN_JEWEL.set(true);
        ShamsNativePlugin inst = activeInstance;
        if (inst != null) {
            JSObject data = new JSObject();
            data.put("open", true);
            if (!pendingTargetAction.isEmpty()) {
                data.put("targetAction", pendingTargetAction);
            }
            inst.notifyListeners("jewelOpenMenu", data, true);
        }
    }

    @PluginMethod
    public void checkPermissionsStatus(PluginCall call) {
        Context ctx = getContext();
        boolean notifGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }

        boolean overlayGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);

        boolean batteryExempt = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryExempt = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject ret = new JSObject();
        ret.put("notifications", notifGranted);
        ret.put("overlay", overlayGranted);
        ret.put("batteryOptimization", batteryExempt);
        ret.put("serviceRunning", ShamsForegroundService.isRunning());
        ret.put("overlayEnabled", ShamsForegroundService.isOverlayEnabled(ctx));
        ret.put("showInsideApp", ShamsForegroundService.isShowInsideAppEnabled(ctx));
        ret.put("showOutsideApp", ShamsForegroundService.isShowOutsideAppEnabled(ctx));
        ret.put("androidSdk", Build.VERSION.SDK_INT);
        ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        ret.put("brand", Build.BRAND != null ? Build.BRAND : "");
        ret.put("model", Build.MODEL != null ? Build.MODEL : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
        JSObject ret = new JSObject();
        ret.put("openedSettings", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestBatteryOptimizationExemption(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        if (pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        intent.setData(Uri.parse("package:" + ctx.getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
        }
        JSObject ret = new JSObject();
        ret.put("openedSettings", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + ctx.getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        boolean opened = false;
        try {
            ctx.startActivity(intent);
            opened = true;
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("opened", opened);
        call.resolve(ret);
    }

    @PluginMethod
    public void startUnifiedService(PluginCall call) {
        ShamsKeepAliveReceiver.schedulePeriodic(getContext());
        ShamsForegroundService.startUnified(getContext());
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setOverlayJewelVisible(PluginCall call) {
        boolean visible = Boolean.TRUE.equals(call.getBoolean("visible", true));
        Context ctx = getContext();
        ShamsForegroundService.saveVisibilityMode(
                ctx,
                ShamsForegroundService.isShowInsideAppEnabled(ctx),
                visible
        );
        Intent intent = new Intent(ctx, ShamsForegroundService.class);
        intent.setAction(visible ? ShamsForegroundService.ACTION_SHOW_OVERLAY : ShamsForegroundService.ACTION_HIDE_OVERLAY);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("visible", visible);
        call.resolve(ret);
    }

    @PluginMethod
    public void setJewelVisibilityMode(PluginCall call) {
        boolean showInsideApp = Boolean.TRUE.equals(call.getBoolean("showInsideApp", true));
        boolean showOutsideApp = Boolean.TRUE.equals(call.getBoolean("showOutsideApp", true));
        Context ctx = getContext();
        ShamsForegroundService.saveVisibilityMode(ctx, showInsideApp, showOutsideApp);

        Intent intent = new Intent(ctx, ShamsForegroundService.class);
        intent.setAction(ShamsForegroundService.ACTION_SET_VISIBILITY_MODE);
        intent.putExtra(ShamsForegroundService.EXTRA_SHOW_INSIDE_APP, showInsideApp);
        intent.putExtra(ShamsForegroundService.EXTRA_SHOW_OUTSIDE_APP, showOutsideApp);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
        } catch (Exception ignored) {
        }

        JSObject ret = new JSObject();
        ret.put("showInsideApp", showInsideApp);
        ret.put("showOutsideApp", showOutsideApp);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyAppForegroundState(PluginCall call) {
        boolean inForeground = Boolean.TRUE.equals(call.getBoolean("inForeground", true));
        ShamsForegroundService.onAppForegroundChanged(getContext(), inForeground);
        JSObject ret = new JSObject();
        ret.put("inForeground", inForeground);
        call.resolve(ret);
    }

    @PluginMethod
    public void setJewelBadgeCount(PluginCall call) {
        Integer raw = call.getInt("count", 0);
        int safeCount = raw != null ? Math.max(0, raw) : 0;
        Context ctx = getContext();
        ShamsForegroundService.saveBadgeCount(ctx, safeCount);
        if (ShamsForegroundService.isRunning() && ShamsForegroundService.isOverlayEnabled(ctx)) {
            Intent intent = new Intent(ctx, ShamsForegroundService.class);
            intent.setAction(ShamsForegroundService.ACTION_UPDATE_BADGE);
            intent.putExtra(ShamsForegroundService.EXTRA_BADGE_COUNT, safeCount);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ctx.startForegroundService(intent);
                } else {
                    ctx.startService(intent);
                }
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("count", safeCount);
        call.resolve(ret);
    }

    @PluginMethod
    public void setJewelNotificationSummary(PluginCall call) {
        int total = safeInt(call.getInt("total", 0));
        int privateStore = safeInt(call.getInt("privateStore", 0));
        int publicMarket = safeInt(call.getInt("publicMarket", 0));
        int adminMessages = safeInt(call.getInt("adminMessages", 0));
        int familyMessages = safeInt(call.getInt("familyMessages", 0));
        int general = safeInt(call.getInt("general", 0));
        String latestTitle = call.getString("latestTitle", "");
        String latestBody = call.getString("latestBody", "");
        String latestCategory = call.getString("latestCategory", "general");

        Context ctx = getContext();
        ShamsForegroundService.saveNotificationSummary(
                ctx,
                total,
                privateStore,
                publicMarket,
                adminMessages,
                familyMessages,
                general,
                latestTitle,
                latestBody,
                latestCategory
        );

        if (ShamsForegroundService.isRunning()) {
            Intent intent = new Intent(ctx, ShamsForegroundService.class);
            intent.setAction(ShamsForegroundService.ACTION_UPDATE_SUMMARY);
            intent.putExtra(ShamsForegroundService.EXTRA_BADGE_COUNT, total);
            intent.putExtra(ShamsForegroundService.EXTRA_PRIVATE_STORE_COUNT, privateStore);
            intent.putExtra(ShamsForegroundService.EXTRA_PUBLIC_MARKET_COUNT, publicMarket);
            intent.putExtra(ShamsForegroundService.EXTRA_ADMIN_MESSAGES_COUNT, adminMessages);
            intent.putExtra(ShamsForegroundService.EXTRA_FAMILY_MESSAGES_COUNT, familyMessages);
            intent.putExtra(ShamsForegroundService.EXTRA_GENERAL_COUNT, general);
            intent.putExtra(ShamsForegroundService.EXTRA_LATEST_TITLE, latestTitle != null ? latestTitle : "");
            intent.putExtra(ShamsForegroundService.EXTRA_LATEST_BODY, latestBody != null ? latestBody : "");
            intent.putExtra(ShamsForegroundService.EXTRA_LATEST_CATEGORY, latestCategory != null ? latestCategory : "general");
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ctx.startForegroundService(intent);
                } else {
                    ctx.startService(intent);
                }
            } catch (Exception ignored) {
            }
        }

        JSObject ret = new JSObject();
        ret.put("total", total);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingJewelOpen(PluginCall call) {
        boolean pending = PENDING_OPEN_JEWEL.getAndSet(false);
        String action = pendingTargetAction;
        pendingTargetAction = "";
        JSObject ret = new JSObject();
        ret.put("shouldOpenMenu", pending);
        if (action != null && !action.isEmpty()) {
            ret.put("targetAction", action);
        }
        call.resolve(ret);
    }

    private static int safeInt(Integer value) {
        return value != null ? Math.max(0, value) : 0;
    }
}
