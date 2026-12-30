package com.asoc.orrery;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** What the page asks of the app around it. The calls, the same in every shell, are described in native/README.md. */
@CapacitorPlugin(name = "OrreryShell")
public class OrreryShellPlugin extends Plugin {

    private Secrets secrets;

    @Override
    public void load() {
        secrets = new Secrets(getContext());
        pressed = OrreryWidgets.asked(getActivity() == null ? null : getActivity().getIntent());
        OrreryWidgets.start(getContext());
    }

    // ---- home screen widgets (docs/WIDGETS.md): the page leaves a summary behind, and asks what a press on one wanted

    private String pressed;

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String what = OrreryWidgets.asked(intent);
        if (what == null) return;
        pressed = what;
        getBridge().eval("window.T && T.widgetPress && T.widgetPress()", null);   // a page still starting asks by itself
    }

    @PluginMethod
    public void widgetsWrite(PluginCall call) {
        if (OrreryWidgets.keep(getContext(), call.getString("text", ""))) call.resolve();
        else call.reject("the widgets' summary could not be written");
    }

    @PluginMethod
    public void widgetsPress(PluginCall call) {
        JSObject r = new JSObject();
        r.put("what", pressed == null ? "" : pressed);
        pressed = null;
        call.resolve(r);
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("fontScale", getContext().getResources().getConfiguration().fontScale);
        r.put("version", BuildConfig.VERSION_NAME);
        call.resolve(r);
    }

    @PluginMethod
    public void backState(PluginCall call) {
        boolean can = Boolean.TRUE.equals(call.getBoolean("can", false));
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).pageCanGoBack(can);
            call.resolve();
        });
    }

    // ---- secrets

    @PluginMethod
    public void secretSet(PluginCall call) {
        String key = call.getString("key"), value = call.getString("value");
        if (key == null || value == null) {
            call.reject("a key and a value are needed");
            return;
        }
        try {
            secrets.set(key, value);
            call.resolve();
        } catch (Exception e) {
            call.reject("the keystore refused");
        }
    }

    @PluginMethod
    public void secretGet(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", secrets.get(call.getString("key", "")));
        call.resolve(r);
    }

    @PluginMethod
    public void secretRemove(PluginCall call) {
        secrets.remove(call.getString("key", ""));
        call.resolve();
    }

    // ---- the app's own copy of the workspace, beside what the web view keeps

    private AtomicFile mirror() {
        return new AtomicFile(new File(getContext().getFilesDir(), "workspace.json"));
    }

    @PluginMethod
    public void mirrorWrite(PluginCall call) {
        String text = call.getString("text", "");
        AtomicFile f = mirror();
        if (text == null || text.isEmpty()) {
            f.delete();
            call.resolve();
            return;
        }
        FileOutputStream out = null;
        try {
            out = f.startWrite();
            out.write(text.getBytes(StandardCharsets.UTF_8));
            f.finishWrite(out);
            call.resolve();
        } catch (IOException e) {
            if (out != null) f.failWrite(out);
            call.reject("the copy could not be written");
        }
    }

    @PluginMethod
    public void mirrorRead(PluginCall call) {
        JSObject r = new JSObject();
        try {
            r.put("text", new String(mirror().readFully(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            r.put("text", "");
        }
        call.resolve(r);
    }

    // ---- a file you save where you choose, through the system's own picker: no storage permission is asked for

    private File waiting() {
        return new File(getContext().getCacheDir(), "to-save");
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String data = call.getString("base64");
        if (data == null) {
            call.reject("nothing to save");
            return;
        }
        try (OutputStream out = new FileOutputStream(waiting())) {
            out.write(Base64.decode(data, Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException e) {
            call.reject("it could not be prepared");
            return;
        }
        // the bytes wait in a file; left in the call they would be packed into the activity's saved state, which has no room
        call.getData().remove("base64");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "orrery"));
        try {
            startActivityForResult(call, i, "chosen");
        } catch (android.content.ActivityNotFoundException e) {
            waiting().delete();
            call.reject("this device has no file picker");
        }
    }

    @ActivityCallback
    private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        JSObject r = new JSObject();
        if (uri == null) {
            waiting().delete();
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        try (InputStream in = new FileInputStream(waiting()); OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("closed");
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n);
            out.flush();
            r.put("saved", true);
            call.resolve(r);
        } catch (IOException | SecurityException e) {
            call.reject("the place you chose did not take it");
        } finally {
            waiting().delete();
        }
    }
}
