package com.alshams.craft;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static final String EXTRA_OPEN_JEWEL_MENU = "alshams_open_jewel_menu";
    public static final String EXTRA_JEWEL_ACTION = "alshams_jewel_action";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShamsNativePlugin.class);
        super.onCreate(savedInstanceState);
        ensureKeepAliveRunning();
        ShamsForegroundService.onAppForegroundChanged(this, true);
        handleJewelIntent(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        ensureKeepAliveRunning();
        ShamsForegroundService.onAppForegroundChanged(this, true);
    }

    @Override
    public void onPause() {
        super.onPause();
        ShamsForegroundService.onAppForegroundChanged(this, false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        ensureKeepAliveRunning();
        ShamsForegroundService.onAppForegroundChanged(this, true);
        handleJewelIntent(intent);
    }

    private void ensureKeepAliveRunning() {
        ShamsKeepAliveReceiver.schedulePeriodic(this);
        ShamsWatchdogJobService.schedule(this);
        if (!ShamsForegroundService.isRunning()) {
            ShamsForegroundService.startUnified(this);
        }
    }

    private void handleJewelIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(EXTRA_OPEN_JEWEL_MENU, false)) {
            String action = intent.getStringExtra(EXTRA_JEWEL_ACTION);
            intent.removeExtra(EXTRA_OPEN_JEWEL_MENU);
            intent.removeExtra(EXTRA_JEWEL_ACTION);
            ShamsNativePlugin.markOpenMenuRequested(action);
        }
    }
}
