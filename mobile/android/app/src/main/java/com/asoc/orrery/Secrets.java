package com.asoc.orrery;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * The git token, sealed with a key that lives in Android's keystore and never leaves it. What is written to the app's own
 * storage is ciphertext, bound to its name; it is left out of backups, since the key could not follow it to another phone.
 */
final class Secrets {

    private static final String KEY = "orrery.secrets.v1";
    private static final String STORE = "AndroidKeyStore";
    static final String FILE = "orrery_secrets";
    private final SharedPreferences prefs;

    Secrets(Context context) {
        prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    private static SecretKey key(boolean make) throws Exception {
        KeyStore ks = KeyStore.getInstance(STORE);
        ks.load(null);
        KeyStore.Entry e = ks.getEntry(KEY, null);
        if (e instanceof KeyStore.SecretKeyEntry) return ((KeyStore.SecretKeyEntry) e).getSecretKey();
        if (!make) return null;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        g.init(
            new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return g.generateKey();
    }

    synchronized void set(String name, String value) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key(true));
        c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        byte[] sealed = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] iv = c.getIV();
        byte[] out = new byte[1 + iv.length + sealed.length];
        out[0] = (byte) iv.length;
        System.arraycopy(iv, 0, out, 1, iv.length);
        System.arraycopy(sealed, 0, out, 1 + iv.length, sealed.length);
        if (!prefs.edit().putString(name, Base64.encodeToString(out, Base64.NO_WRAP)).commit()) throw new IllegalStateException("storage refused");
    }

    /** The secret, or null when there is none or when its key is gone (a restored phone, a cleared keystore). */
    synchronized String get(String name) {
        String s = prefs.getString(name, null);
        if (s == null) return null;
        try {
            byte[] in = Base64.decode(s, Base64.NO_WRAP);
            SecretKey k = key(false);
            if (k == null) throw new GeneralSecurityException("no key");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, in, 1, in[0]));
            c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
            return new String(c.doFinal(Arrays.copyOfRange(in, 1 + in[0], in.length)), StandardCharsets.UTF_8);
        } catch (Exception e) {
            prefs.edit().remove(name).apply();
            return null;
        }
    }

    synchronized void remove(String name) {
        prefs.edit().remove(name).commit();
    }
}
