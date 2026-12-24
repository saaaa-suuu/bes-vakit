package io.github.saaaa_suuu.besvakit;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/** The app itself: the tracker (the website), connected to the widget. */
public class TrackerActivity extends Activity {
    private static final int OPEN = 1, SAVE = 2, NOTICE = 3, SOURCE = 4;
    // Hands the records to the widget now and after every change, and saves backups as a real file
    private static final String CONNECT = "(() => { if (window.besvakitConnected) return; window.besvakitConnected = true;"
            + "const KEY = 'besvakit.v1', read = () => localStorage.getItem(KEY) || '{}', set = Storage.prototype.setItem;"
            + "const choices = () => { try { BesVakitApp.language(settings.lang);"
            + "const c = CITIES.find(x => x[0] === settings.city); BesVakitApp.city(c[0], c[1]); } catch (e) {} };"
            + "Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (k === KEY) BesVakitApp.records(read());"
            + "if (k === 'besvakit.settings') choices(); };"
            + "document.getElementById('export')?.addEventListener('click', e => { e.stopImmediatePropagation();"
            + "BesVakitApp.backup(JSON.stringify({ app: 'besvakit', version: 1, data: JSON.parse(read()) }, null, 1)); }, true);"
            + "BesVakitApp.records(read()); choices(); })()";

    private WebView web;
    private TextView offline;
    private ValueCallback<Uri[]> chooser;
    private String backup;
    private String update; // the new version that waits for the permission to install
    private boolean failed;

    @Override
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) update = state.getString("update");
        Updater.screen = this;
        web = new WebView(this);
        web.setBackgroundColor(0);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "BesVakitApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(Store.SITE)) return false;
                try { // only our own site opens in here
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                } catch (ActivityNotFoundException ignored) { /* nothing can open it */ }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) failed = true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                web.setVisibility(failed ? View.INVISIBLE : View.VISIBLE);
                offline.setVisibility(failed ? View.VISIBLE : View.GONE);
                if (!failed && url.startsWith(Store.SITE)) web.evaluateJavascript(CONNECT, null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                // Many phones do not recognise .json, so show every file; the tracker checks the content
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(pick, OPEN);
                } catch (ActivityNotFoundException e) {
                    chooser = null;
                    return false;
                }
                return true;
            }
        });

        offline = new TextView(this);
        offline.setText(Store.texts(this).offline);
        offline.setTextSize(17);
        offline.setGravity(Gravity.CENTER);
        offline.setPadding(64, 64, 64, 64);
        offline.setVisibility(View.GONE);
        offline.setOnClickListener(v -> load());

        FrameLayout frame = new FrameLayout(this);
        frame.setFitsSystemWindows(true);
        frame.addView(web);
        frame.addView(offline);
        setContentView(frame);
        load();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Context app = getApplicationContext();
        PrayerWidget.updateAll(app);
        new Thread(() -> { if (Store.shouldRefresh(app) && Store.refresh(app)) PrayerWidget.updateAll(app); }).start();
    }

    /** Android may close the app when the permission is given, so the waiting version is kept. */
    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("update", update);
    }

    private void startUpdate(String url) {
        if (getPackageManager().canRequestPackageInstalls()) {
            Updater.start(getApplicationContext(), url);
            return;
        }
        update = url;
        try {
            startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())), SOURCE);
        } catch (ActivityNotFoundException e) { // no such screen: the phone asks by itself
            Updater.start(getApplicationContext(), url);
        }
    }

    /** Nothing was installed: the box in the tracker offers the update again. */
    void updateOver() {
        web.evaluateJavascript("window.renderUpdate && renderUpdate()", null);
    }

    private void load() {
        failed = false;
        web.loadUrl(Store.SITE);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        Uri file = result == RESULT_OK && intent != null ? intent.getData() : null;
        if (request == SOURCE) {
            String url = update;
            update = null;
            // Newer phones can also be set to "ask every time": that is not a yes yet, but the phone asks when we start
            boolean asks = Build.VERSION.SDK_INT >= 37;
            if (url != null && (asks || getPackageManager().canRequestPackageInstalls())) Updater.start(getApplicationContext(), url);
            else updateOver();
        } else if (request == OPEN && chooser != null) {
            chooser.onReceiveValue(file == null ? null : new Uri[] {file});
            chooser = null;
        } else if (request == SAVE && file != null && backup != null) {
            try (OutputStream out = getContentResolver().openOutputStream(file)) {
                if (out == null) throw new IOException("no file");
                out.write(backup.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) {
                Toast.makeText(this, Store.texts(this).saveFailed, Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == NOTICE) setNotice(true);
    }

    private void setNotice(boolean on) {
        PrayerNotice.set(getApplicationContext(), on && PrayerNotice.allowed(this));
        if (on && !PrayerNotice.allowed(this)) Toast.makeText(this, Store.texts(this).notAllowed, Toast.LENGTH_LONG).show();
        web.evaluateJavascript("window.markNotice && markNotice()", null);
    }

    @Override
    protected void onDestroy() {
        if (Updater.screen == this) Updater.screen = null;
        web.destroy();
        super.onDestroy();
    }

    private final class Bridge {
        @JavascriptInterface
        public void records(String json) {
            if (Store.saveRecords(getApplicationContext(), json)) PrayerWidget.updateAll(getApplicationContext());
        }

        @JavascriptInterface
        public void language(String code) {
            if (Store.saveLanguage(getApplicationContext(), code)) PrayerWidget.updateAll(getApplicationContext());
        }

        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION_NAME;
        }

        @JavascriptInterface
        public void update(String url) {
            runOnUiThread(() -> startUpdate(url));
        }

        @JavascriptInterface
        public boolean notice() {
            return PrayerNotice.on(getApplicationContext());
        }

        @JavascriptInterface
        public void setNotice(boolean on) {
            runOnUiThread(() -> {
                if (on && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !PrayerNotice.allowed(TrackerActivity.this)) {
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTICE);
                } else {
                    TrackerActivity.this.setNotice(on);
                }
            });
        }

        @JavascriptInterface
        public void addWidget() {
            runOnUiThread(() -> {
                AppWidgetManager manager = getSystemService(AppWidgetManager.class);
                if (!manager.isRequestPinAppWidgetSupported()
                        || !manager.requestPinAppWidget(new ComponentName(TrackerActivity.this, PrayerWidget.class), null, null)) {
                    Toast.makeText(TrackerActivity.this, Store.texts(TrackerActivity.this).hint, Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void city(String id, String name) {
            Context app = getApplicationContext();
            if (!Store.saveCity(app, id, name)) return;
            PrayerWidget.updateAll(app); // the new name now, the new times as soon as they are downloaded
            if (Store.refresh(app)) PrayerWidget.updateAll(app);
        }

        @JavascriptInterface
        public void backup(String json) {
            runOnUiThread(() -> {
                backup = json;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/json").putExtra(Intent.EXTRA_TITLE, "bes-vakit-" + LocalDate.now() + ".json"), SAVE);
                } catch (ActivityNotFoundException ignored) { /* no file app on this phone */ }
            });
        }
    }
}
