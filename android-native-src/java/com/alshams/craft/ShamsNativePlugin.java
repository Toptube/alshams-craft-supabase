package com.alshams.craft;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.os.Bundle;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Capacitor Native Bridge for Al-Shamsawya:
 * - Unified real Android runtime permissions (POST_NOTIFICATIONS, RECORD_AUDIO, CAMERA,
 *   ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION, SYSTEM_ALERT_WINDOW, BATTERY_OPTIMIZATIONS)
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
                ),
                @Permission(
                        alias = "microphone",
                        strings = { Manifest.permission.RECORD_AUDIO }
                ),
                @Permission(
                        alias = "camera",
                        strings = { Manifest.permission.CAMERA }
                ),
                @Permission(
                        alias = "geolocation",
                        strings = {
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                        }
                )
        }
)
public class ShamsNativePlugin extends Plugin {

    private static final AtomicBoolean PENDING_OPEN_JEWEL = new AtomicBoolean(false);
    private static volatile String pendingTargetAction = "";
    private static volatile String pendingAuthCallbackUrl = "";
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

    public static void deliverAuthCallbackUrl(String callbackUrl) {
        if (callbackUrl == null || !callbackUrl.startsWith("com.alshams.craft://auth-callback")) {
            return;
        }
        pendingAuthCallbackUrl = callbackUrl;
        ShamsNativePlugin inst = activeInstance;
        if (inst != null) {
            JSObject data = new JSObject();
            data.put("url", callbackUrl);
            inst.notifyListeners("oauthCallback", data, true);
        }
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

    private boolean hasPermissionGranted(Context ctx, String perm) {
        return ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkPermissionsStatus(PluginCall call) {
        Context ctx = getContext();
        boolean notifGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifGranted = hasPermissionGranted(ctx, Manifest.permission.POST_NOTIFICATIONS);
        }

        boolean micGranted = hasPermissionGranted(ctx, Manifest.permission.RECORD_AUDIO);
        boolean cameraGranted = hasPermissionGranted(ctx, Manifest.permission.CAMERA);
        boolean geoGranted = hasPermissionGranted(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                || hasPermissionGranted(ctx, Manifest.permission.ACCESS_COARSE_LOCATION);

        boolean overlayGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);

        boolean batteryExempt = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryExempt = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject ret = new JSObject();
        ret.put("notifications", notifGranted);
        ret.put("microphone", micGranted);
        ret.put("camera", cameraGranted);
        ret.put("geolocation", geoGranted);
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
        if (hasPermissionGranted(getContext(), Manifest.permission.POST_NOTIFICATIONS)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || hasPermissionGranted(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                || getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestMicrophonePermission(PluginCall call) {
        if (hasPermissionGranted(getContext(), Manifest.permission.RECORD_AUDIO)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("microphone", call, "microphonePermsCallback");
    }

    @PermissionCallback
    private void microphonePermsCallback(PluginCall call) {
        boolean granted = hasPermissionGranted(getContext(), Manifest.permission.RECORD_AUDIO)
                || getPermissionState("microphone") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestCameraPermission(PluginCall call) {
        if (hasPermissionGranted(getContext(), Manifest.permission.CAMERA)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("camera", call, "cameraPermsCallback");
    }

    @PermissionCallback
    private void cameraPermsCallback(PluginCall call) {
        boolean granted = hasPermissionGranted(getContext(), Manifest.permission.CAMERA)
                || getPermissionState("camera") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestGeolocationPermission(PluginCall call) {
        Context ctx = getContext();
        if (hasPermissionGranted(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                || hasPermissionGranted(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("geolocation", call, "geolocationPermsCallback");
    }

    @PermissionCallback
    private void geolocationPermsCallback(PluginCall call) {
        Context ctx = getContext();
        boolean granted = hasPermissionGranted(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                || hasPermissionGranted(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                || getPermissionState("geolocation") == PermissionState.GRANTED;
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
        android.app.Activity act = getActivity();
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
        try {
            if (act != null && !act.isFinishing()) {
                act.startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
                Intent appDetails = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appDetails.setData(Uri.parse("package:" + ctx.getPackageName()));
                appDetails.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(appDetails);
            }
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
    public void openExternalAuthUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://"))) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
            return;
        }
        Context ctx = getContext();
        android.app.Activity act = getActivity();
        boolean opened = false;
        try {
            // Launch as Chrome Custom Tab inside the same task stack so returning via
            // com.alshams.craft://auth-callback automatically closes the auth tab and returns directly to the app.
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
            Bundle customTabExtras = new Bundle();
            customTabExtras.putBinder("android.support.customtabs.extra.SESSION", null);
            intent.putExtras(customTabExtras);
            intent.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.parseColor("#0B2C2D"));
            intent.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
            intent.putExtra("android.support.customtabs.extra.ENABLE_URLBAR_HIDING", true);
            intent.addFlags(Intent.FLAG_ACTIVITY_NO_HISTORY);
            if (act != null) {
                act.startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            opened = true;
        } catch (Exception ignored) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                opened = true;
            } catch (Exception ignored2) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("opened", opened);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingAuthCallback(PluginCall call) {
        String url = pendingAuthCallbackUrl;
        pendingAuthCallbackUrl = "";
        JSObject ret = new JSObject();
        ret.put("url", url != null ? url : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void getAppVersionInfo(PluginCall call) {
        Context ctx = getContext();
        long versionCode = 1L;
        String versionName = "1.0.0";
        try {
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                versionCode = pInfo.getLongVersionCode();
            } else {
                //noinspection deprecation
                versionCode = pInfo.versionCode;
            }
            if (pInfo.versionName != null) {
                versionName = pInfo.versionName;
            }
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("packageName", ctx.getPackageName());
        ret.put("versionCode", versionCode);
        ret.put("versionName", versionName);
        call.resolve(ret);
    }

    private static boolean isTrustedUpdateHost(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            if (!"https".equalsIgnoreCase(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String h = host.toLowerCase();
            return h.equals("github.com")
                    || h.endsWith(".githubusercontent.com")
                    || h.equals("alshamsawya.egcraft.workers.dev");
        } catch (Exception e) {
            return false;
        }
    }

    private File downloadApkToCache(Context ctx, String rawUrl, int targetVersionCode, boolean emitProgress) throws Exception {
        if (!isTrustedUpdateHost(rawUrl)) {
            throw new SecurityException("untrusted_update_host");
        }
        String cacheName = targetVersionCode > 0
                ? ("alshamsawya-update-v" + targetVersionCode + ".apk")
                : "alshamsawya-update.apk";
        File outFile = new File(ctx.getCacheDir(), cacheName);
        if (targetVersionCode > 0 && outFile.exists() && outFile.length() > 1_000_000L) {
            if (emitProgress) {
                JSObject prog = new JSObject();
                prog.put("percent", 100);
                notifyListeners("apkUpdateProgress", prog, false);
            }
            return outFile;
        }

        File tmpFile = new File(ctx.getCacheDir(), cacheName + ".part");
        if (tmpFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            tmpFile.delete();
        }

        HttpURLConnection conn = null;
        try {
            String currentUrl = rawUrl;
            int redirects = 0;
            while (redirects < 6) {
                if (!isTrustedUpdateHost(currentUrl)) {
                    throw new SecurityException("untrusted_redirect_host");
                }
                URL url = new URL(currentUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(60000);
                conn.setRequestProperty("User-Agent", "AlShamsawya-Android-Updater");
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.isEmpty()) break;
                    currentUrl = loc;
                    redirects++;
                    continue;
                }
                break;
            }

            if (conn == null || conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                throw new IllegalStateException("download_failed");
            }

            long totalBytes = conn.getContentLengthLong();
            long downloaded = 0L;
            int lastReportedPct = -1;

            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(tmpFile)) {
                byte[] buffer = new byte[16384];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    out.write(buffer, 0, n);
                    downloaded += n;
                    if (emitProgress && totalBytes > 0) {
                        int pct = (int) Math.min(100L, (downloaded * 100L) / totalBytes);
                        if (pct >= lastReportedPct + 5 || pct == 100) {
                            lastReportedPct = pct;
                            JSObject prog = new JSObject();
                            prog.put("percent", pct);
                            notifyListeners("apkUpdateProgress", prog, false);
                        }
                    }
                }
                out.flush();
            }

            if (outFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                outFile.delete();
            }
            if (!tmpFile.renameTo(outFile)) {
                throw new IllegalStateException("cache_finalize_failed");
            }
            return outFile;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {
                }
            }
        }
    }

    @PluginMethod
    public void prefetchUpdateSilently(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final int targetVersionCode = safeInt(call.getInt("versionCode", 0));
        if (!isTrustedUpdateHost(rawUrl)) {
            JSObject ret = new JSObject();
            ret.put("ready", false);
            call.resolve(ret);
            return;
        }
        final Context ctx = getContext();
        new Thread(() -> {
            try {
                File cached = downloadApkToCache(ctx, rawUrl, targetVersionCode, false);
                JSObject ok = new JSObject();
                ok.put("ready", cached != null && cached.exists() && cached.length() > 1_000_000L);
                call.resolve(ok);
            } catch (Exception e) {
                JSObject err = new JSObject();
                err.put("ready", false);
                call.resolve(err);
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndInstallUpdate(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final int targetVersionCode = safeInt(call.getInt("versionCode", 0));
        if (!isTrustedUpdateHost(rawUrl)) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("error", "invalid_url");
            call.resolve(ret);
            return;
        }
        final Context ctx = getContext();

        // Android 8+: request unknown-sources install permission for this app once if needed
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(permIntent);
            } catch (Exception ignored) {
            }
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsInstallPermission", true);
            call.resolve(ret);
            return;
        }

        // Reuse silently pre-downloaded APK if ready, or download fresh & launch native PackageInstaller in-place
        new Thread(() -> {
            try {
                File outFile = downloadApkToCache(ctx, rawUrl, targetVersionCode, true);
                Uri apkUri = FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                ctx.startActivity(installIntent);

                JSObject ok = new JSObject();
                ok.put("started", true);
                call.resolve(ok);
            } catch (Exception e) {
                JSObject err = new JSObject();
                err.put("started", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : "install_error");
                call.resolve(err);
            }
        }).start();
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
    public void showNativeAlertNotification(PluginCall call) {
        String title = call.getString("title", "");
        String body = call.getString("body", "");
        String targetAction = call.getString("targetAction", "notifications");
        String kind = call.getString("kind", "urgent");
        boolean posted = ShamsForegroundService.postLiveAlertNotification(
                getContext(),
                title,
                body,
                targetAction,
                kind
        );
        JSObject ret = new JSObject();
        ret.put("posted", posted);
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
