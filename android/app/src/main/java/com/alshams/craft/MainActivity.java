package com.alshams.craft;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static final String EXTRA_OPEN_JEWEL_MENU = "alshams_open_jewel_menu";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShamsNativePlugin.class);
        super.onCreate(savedInstanceState);
        ensureKeepAliveRunning();
        handleJewelIntent(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        ensureKeepAliveRunning();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        ensureKeepAliveRunning();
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
            intent.removeExtra(EXTRA_OPEN_JEWEL_MENU);
            ShamsNativePlugin.markOpenMenuRequested();
        }
    }
}
