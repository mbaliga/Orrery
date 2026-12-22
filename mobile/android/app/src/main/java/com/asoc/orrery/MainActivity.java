package com.asoc.orrery;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/** The page in a window. What a page cannot do by itself is in {@link OrreryShellPlugin}. */
public class MainActivity extends BridgeActivity {

    /** On only while the page has something of its own to close; off, the system's own "leave the app" gesture is right. */
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            if (getBridge() != null) getBridge().eval("window.T && T.back && T.back()", null);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrreryShellPlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, back);
        // the page sets its type from the system's text size itself, so the web view does not scale it a second time
        if (getBridge() != null) getBridge().getWebView().getSettings().setTextZoom(100);
    }

    void pageCanGoBack(boolean can) {
        back.setEnabled(can);
    }
}
