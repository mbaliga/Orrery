package com.asoc.orrery;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.espresso.Espresso;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Arrays;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** The installed app, started on an emulator: a new person's first minute, the back gesture, the keystore and the copy that
 *  outlives the web view's own storage. */
@RunWith(AndroidJUnit4.class)
public class StartTest {

    private static String js(ActivityScenario<MainActivity> s, String code) {
        AtomicReference<String> out = new AtomicReference<>();
        CountDownLatch done = new CountDownLatch(1);
        s.onActivity(a -> {
            WebView w = a.getBridge().getWebView();
            w.evaluateJavascript("(function(){try{return String(" + code + ")}catch(e){return 'ERR '+e}})()", v -> {
                out.set(v);
                done.countDown();
            });
        });
        try {
            done.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
        String v = out.get();
        return v == null ? "" : v.replaceAll("^\"|\"$", "");
    }

    private static void until(ActivityScenario<MainActivity> s, String what, String code) {
        String last = "";
        for (long end = SystemClock.uptimeMillis() + 60000; SystemClock.uptimeMillis() < end; SystemClock.sleep(400)) if ("true".equals(last = js(s, code))) return;
        throw new AssertionError(what + ": " + last);
    }

    @Test
    public void aFirstMinute() {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            until(s, "the first screen", "!!document.querySelector('.ws-choice.first')");
            assertEquals("the page knows where it is", "android", js(s, "T.shell.platform"));
            js(s, "document.querySelector('.ws-choice.first').click()");
            until(s, "an empty workspace", "!!(window.T && T.ws && T.ws.on() && T.tasks.length === 0 && !T.sheetOpen())");
            js(s, "T.addTask('Water the figs')");
            assertEquals("1", js(s, "T.tasks.length"));

            // back closes what is open, and only then belongs to the system
            js(s, "T.openSettings('workspace')");
            until(s, "settings open", "T.settingsOpen()");
            SystemClock.sleep(2200);
            Espresso.pressBackUnconditionally();
            until(s, "back closed the settings", "!T.settingsOpen()");

            // the token goes into the keystore and comes back; the page's own storage never holds it
            js(s, "T.ws.setToken('tok-emulator-1').then(function(){window.__kept=1})");
            until(s, "the token is kept", "window.__kept===1");
            js(s, "T.shell.call('secretGet',{key:'git'}).then(function(r){window.__got=r.value})");
            until(s, "the token comes back", "window.__got==='tok-emulator-1'");
            assertEquals("false", js(s, "JSON.stringify(localStorage).indexOf('tok-emulator-1')>=0"));

            // the app's own copy brings the workspace back when the web view's storage is cleared
            js(s, "T.shell.call('mirrorWrite',{text:JSON.stringify(T.ws.state())}).then(function(){window.__copied=1})");
            until(s, "the copy is written", "window.__copied===1");
            js(s, "(localStorage.clear(),location.reload())");
            until(s, "the workspace is back", "!!(window.T && T.ws && T.ws.on() && T.tasks.length === 1 && T.tasks[0].title === 'Water the figs')");
            until(s, "no width is lost", "document.documentElement.scrollWidth - window.innerWidth <= 1");
        }
    }

    private static void fontScale(String v) throws Exception {
        InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand("settings put system font_scale " + v).close();
        SystemClock.sleep(1500);
    }

    @Test
    public void thePageFollowsThePhonesTextSize() throws Exception {
        fontScale("1.5");
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            until(s, "the page takes the phone's size", "Math.abs(T.ui.text - 1.5) < 0.01");
            until(s, "no width is lost", "document.documentElement.scrollWidth - window.innerWidth <= 1");
        } finally {
            fontScale("1.0");
        }
    }

    @Test
    public void secretsAreSealedByNameAndForgotten() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Secrets s = new Secrets(c);
        s.set("t", "value ☕");
        assertEquals("value ☕", s.get("t"));
        String stored = c.getSharedPreferences(Secrets.FILE, Context.MODE_PRIVATE).getString("t", "");
        assertTrue("what is stored is not the value", !stored.isEmpty() && !stored.contains("value"));
        c.getSharedPreferences(Secrets.FILE, Context.MODE_PRIVATE).edit().putString("other", stored).commit();
        assertNull("a secret does not open under another name", s.get("other"));
        s.remove("t");
        assertNull(s.get("t"));
    }

    @Test
    public void itAsksForTheNetworkAndNothingElse() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS);
        for (String x : p.requestedPermissions) assertTrue(x, Arrays.asList("android.permission.INTERNET", c.getPackageName() + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION").contains(x));
    }
}
