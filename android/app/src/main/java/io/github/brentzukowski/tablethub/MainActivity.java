package io.github.brentzukowski.tablethub;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Tablet Hub home screen: a full-screen WebView showing the hub page, plus a small
 * "bridge" (HubNative) the page can call for things a web page can't do on its own:
 * Google sign-in without the hourly reconnect, opening apps, voice notes, and talking
 * to a Hue bridge on the home Wi-Fi.
 */
public class MainActivity extends Activity {
    static final String HOME_URL = "https://brentzukowski.github.io/tablet-hub/";
    static final String OFFLINE_URL = "file:///android_asset/offline.html";

    // Same three permissions the web page asks for.
    static final List<Scope> SCOPES = Arrays.asList(
            new Scope("https://www.googleapis.com/auth/calendar.readonly"),
            new Scope("https://www.googleapis.com/auth/tasks"),
            new Scope("https://www.googleapis.com/auth/drive.appdata"));

    static final int RC_AUTH = 1, RC_SPEECH = 2, RC_LOCATION = 3;

    WebView web;
    /** The page now showing; the bridge checks it before doing anything. */
    volatile String currentUrl;
    private String authCallback, speechCallback;
    private GeolocationPermissions.Callback geoCallback;
    private String geoOrigin;

    /** True only for pages of the hub itself; the bridge refuses everything else. */
    static boolean isHub(String url) {
        if (url == null) return false;
        Uri u = Uri.parse(url);
        return "https".equals(u.getScheme()) && "brentzukowski.github.io".equals(u.getHost())
                && u.getPath() != null && u.getPath().startsWith("/tablet-hub");
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xFF101626);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // timer chime
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);

        web.addJavascriptInterface(new HubBridge(this), "HubNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (isHub(url)) return false; // stay in the hub
                openOutside(url);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                currentUrl = url;
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                currentUrl = url;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                // No network and no saved copy yet: show a small "try again" page.
                if (req.isForMainFrame()) view.loadUrl(OFFLINE_URL);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (!isHub(origin + "/tablet-hub")) { cb.invoke(origin, false, false); return; }
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin, true, false);
                } else {
                    geoCallback = cb; geoOrigin = origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, RC_LOCATION);
                }
            }
        });

        web.loadUrl(HOME_URL);
    }

    /** Links that aren't the hub: Android app links (intent:) or other web pages. */
    void openOutside(String url) {
        try {
            Intent i;
            if (url.startsWith("intent:")) {
                i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                i.setComponent(null);
                i.setSelector(null);
            } else {
                i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            event("hubtoast", "Couldn't open that");
        }
    }

    /** Send a small event to the page, e.g. when Home is pressed. */
    void event(String name, String detail) {
        if (web == null) return;
        String js = "window.dispatchEvent(new CustomEvent(" + JSONObject.quote(name)
                + ",{detail:" + JSONObject.quote(detail == null ? "" : detail) + "}))";
        web.evaluateJavascript(js, null);
    }

    /** Answer a call the page made through the bridge. */
    void reply(String callbackId, JSONObject result) {
        if (callbackId == null || web == null) return;
        String js = "window.HubNativeReply&&window.HubNativeReply(" + JSONObject.quote(callbackId) + "," + result + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    static JSONObject ok(String key, String value) {
        JSONObject o = new JSONObject();
        try { o.put("ok", true); o.put(key, value); } catch (Exception ignored) { }
        return o;
    }

    static JSONObject fail(String why) {
        JSONObject o = new JSONObject();
        try { o.put("ok", false); o.put("error", why == null ? "unknown" : why); } catch (Exception ignored) { }
        return o;
    }

    // ---------- Google sign-in ----------
    /** Gets a fresh Google access token. Silent unless `interactive` and Google needs you to OK it. */
    void authorize(String cb, boolean interactive) {
        AuthorizationRequest req = AuthorizationRequest.builder().setRequestedScopes(SCOPES).build();
        Identity.getAuthorizationClient(this).authorize(req)
                .addOnSuccessListener(res -> {
                    if (res.hasResolution()) {
                        if (!interactive || res.getPendingIntent() == null) { reply(cb, fail("needs_consent")); return; }
                        if (authCallback != null) reply(authCallback, fail("replaced"));
                        authCallback = cb;
                        try {
                            startIntentSenderForResult(res.getPendingIntent().getIntentSender(), RC_AUTH, null, 0, 0, 0);
                        } catch (IntentSender.SendIntentException e) {
                            authCallback = null;
                            reply(cb, fail(e.getMessage()));
                        }
                    } else {
                        reply(cb, ok("token", res.getAccessToken()));
                    }
                })
                .addOnFailureListener(e -> reply(cb, fail(e.getMessage())));
    }

    // ---------- Voice notes ----------
    void startSpeech(String cb) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your note");
        if (speechCallback != null) reply(speechCallback, fail("replaced"));
        speechCallback = cb;
        try {
            startActivityForResult(i, RC_SPEECH);
        } catch (ActivityNotFoundException e) {
            speechCallback = null;
            reply(cb, fail("No voice typing app found"));
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RC_AUTH) {
            String cb = authCallback; authCallback = null;
            if (resultCode != RESULT_OK) { reply(cb, fail("cancelled")); return; }
            try {
                AuthorizationResult r = Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data);
                reply(cb, r.getAccessToken() != null ? ok("token", r.getAccessToken()) : fail("no token"));
            } catch (Exception e) {
                reply(cb, fail(e.getMessage()));
            }
        } else if (requestCode == RC_SPEECH) {
            String cb = speechCallback; speechCallback = null;
            ArrayList<String> said = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (resultCode == RESULT_OK && said != null && !said.isEmpty()) reply(cb, ok("text", said.get(0)));
            else reply(cb, fail("cancelled"));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] perms, int[] results) {
        if (requestCode == RC_LOCATION && geoCallback != null) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            geoCallback.invoke(geoOrigin, granted, false);
            geoCallback = null;
        }
    }

    // ---------- Home-screen behaviour ----------
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Pressing Home while the hub is showing: jump back to the first page.
        if (intent != null && intent.hasCategory(Intent.CATEGORY_HOME)) event("hubhome", null);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        // A home screen has nowhere to go "back" to: let the page close any open panel instead.
        if (web != null && web.canGoBack()) web.goBack();
        else event("hubback", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.onResume(); event("hubresume", null); }
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
