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
        handleJewelIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleJewelIntent(intent);
    }

    private void handleJewelIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(EXTRA_OPEN_JEWEL_MENU, false)) {
            intent.removeExtra(EXTRA_OPEN_JEWEL_MENU);
            ShamsNativePlugin.markOpenMenuRequested();
        }
    }
}
