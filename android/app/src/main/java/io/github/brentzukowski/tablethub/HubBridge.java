package io.github.brentzukowski.tablethub;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.LauncherActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.content.pm.LauncherApps;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.List;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * What the hub page can ask the app to do, as window.HubNative in JavaScript.
 * Every method first checks that the hub itself is the page asking.
 * Slow jobs answer later through window.HubNativeReply(callbackId, result).
 */
public class HubBridge {
    private final MainActivity act;

    HubBridge(MainActivity act) { this.act = act; }

    private boolean allowed() { return MainActivity.isHub(act.currentUrl); }

    @JavascriptInterface
    public String version() {
        try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName; }
        catch (PackageManager.NameNotFoundException e) { return "?"; }
    }

    // ---------- Google ----------
    /** Fresh Google token. interactive=false never shows a screen. */
    @JavascriptInterface
    public void getToken(String cb, boolean interactive) {
        if (!allowed()) return;
        act.runOnUiThread(() -> act.authorize(cb, interactive));
    }

    // ---------- Apps ----------
    /** Every app you could open from an app drawer: [{label, pkg}], A to Z. */
    @JavascriptInterface
    public String listApps() {
        JSONArray out = new JSONArray();
        if (!allowed()) return out.toString();
        LauncherApps la = (LauncherApps) act.getSystemService(Context.LAUNCHER_APPS_SERVICE);
        List<LauncherActivityInfo> list = la.getActivityList(null, Process.myUserHandle());
        list.sort((a, b) -> a.getLabel().toString().compareToIgnoreCase(b.getLabel().toString()));
        for (LauncherActivityInfo i : list) {
            String pkg = i.getApplicationInfo().packageName;
            if (pkg.equals(act.getPackageName())) continue;
            try {
                JSONObject o = new JSONObject();
                o.put("label", i.getLabel().toString());
                o.put("pkg", pkg);
                out.put(o);
            } catch (Exception ignored) { }
        }
        return out.toString();
    }

    /** An app's icon as a small PNG picture (data: link), or "" if not found. */
    @JavascriptInterface
    public String appIcon(String pkg) {
        if (!allowed()) return "";
        try {
            Drawable d = act.getPackageManager().getApplicationIcon(pkg);
            int size = 96;
            Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(bmp);
            d.setBounds(0, 0, size, size);
            d.draw(c);
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.PNG, 100, bytes);
            return "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    /** Open an app by its package name. False if it isn't installed. */
    @JavascriptInterface
    public boolean launchApp(String pkg) {
        if (!allowed()) return false;
        Intent i = act.getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) return false;
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        act.runOnUiThread(() -> act.startActivity(i));
        return true;
    }

    /** Android's "Default home app" screen, to switch back to Lawnchair. */
    @JavascriptInterface
    public void openHomeSettings() {
        if (!allowed()) return;
        Intent i = new Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        act.runOnUiThread(() -> act.startActivity(i));
    }

    // ---------- Voice ----------
    @JavascriptInterface
    public void speech(String cb) {
        if (!allowed()) return;
        act.runOnUiThread(() -> act.startSpeech(cb));
    }

    // ---------- Hue bridge on the home Wi-Fi (groundwork) ----------
    /**
     * Send one request to a Hue bridge, e.g. hue(cb, "GET", "https://192.168.1.20/api/0/config", "").
     * Only home-network addresses are allowed. The bridge uses a self-made certificate, so the
     * app remembers the certificate it sees the first time and refuses if it ever changes
     * ("trust on first use"). Answers {ok, status, body}.
     */
    @JavascriptInterface
    public void hue(String cb, String method, String url, String body) {
        if (!allowed()) return;
        new Thread(() -> act.reply(cb, hueCall(method, url, body))).start();
    }

    private JSONObject hueCall(String method, String url, String body) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(url);
            String proto = u.getProtocol();
            if (!proto.equals("https") && !proto.equals("http")) return MainActivity.fail("bad address");
            if (!isLocalIp(u.getHost())) return MainActivity.fail("only home-network addresses are allowed");
            if (!method.matches("GET|PUT|POST|DELETE")) return MainActivity.fail("bad method");
            c = (HttpURLConnection) u.openConnection();
            if (c instanceof HttpsURLConnection) {
                HttpsURLConnection h = (HttpsURLConnection) c;
                SSLContext ssl = SSLContext.getInstance("TLS");
                ssl.init(null, new TrustManager[]{new PinOnFirstUse(u.getHost())}, null);
                h.setSSLSocketFactory(ssl.getSocketFactory());
                h.setHostnameVerifier((host, session) -> true); // the pinned certificate is the check
            }
            c.setConnectTimeout(4000);
            c.setReadTimeout(8000);
            c.setRequestMethod(method);
            if (body != null && !body.isEmpty() && !method.equals("GET")) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = c.getOutputStream()) { os.write(body.getBytes(StandardCharsets.UTF_8)); }
            }
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = "";
            if (in != null) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0 && bytes.size() < 1_000_000) bytes.write(buf, 0, n);
                in.close();
                text = bytes.toString("UTF-8");
            }
            JSONObject o = new JSONObject();
            o.put("ok", status < 400);
            o.put("status", status);
            o.put("body", text);
            return o;
        } catch (Exception e) {
            return MainActivity.fail(e.getMessage());
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Private (home-network) IPv4 addresses only: 10.x, 172.16-31.x, 192.168.x. */
    static boolean isLocalIp(String host) {
        if (host == null || !host.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return false;
        try {
            return InetAddress.getByName(host).isSiteLocalAddress();
        } catch (Exception e) {
            return false;
        }
    }

    /** Accepts the bridge's self-made certificate the first time, then only that same one. */
    private class PinOnFirstUse implements X509TrustManager {
        private final String host;
        PinOnFirstUse(String host) { this.host = host; }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            if (chain == null || chain.length == 0) throw new CertificateException("no certificate");
            String seen;
            try {
                byte[] hash = MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                seen = Base64.encodeToString(hash, Base64.NO_WRAP);
            } catch (Exception e) {
                throw new CertificateException(e);
            }
            SharedPreferences p = act.getSharedPreferences("hue-pins", Context.MODE_PRIVATE);
            String pinned = p.getString(host, null);
            if (pinned == null) p.edit().putString(host, seen).apply();
            else if (!pinned.equals(seen)) throw new CertificateException("Hue bridge certificate changed");
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            throw new CertificateException("not used");
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }
}
