package io.github.saaaa_suuu.besvakit;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.RadioGroup;
import android.widget.TextView;

import java.time.ZonedDateTime;

/** Small settings screen: preview, language, and a button that places the widget. */
public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);

        RadioGroup languages = findViewById(R.id.languages);
        Texts now = Store.texts(this);
        languages.check(now == Texts.NL ? R.id.nl : now == Texts.EN ? R.id.en : R.id.tr);
        languages.setOnCheckedChangeListener((group, id) -> {
            String code = id == R.id.nl ? "nl" : id == R.id.en ? "en" : "tr";
            Store.prefs(this).edit().putString("lang", code).apply();
            draw();
            PrayerWidget.updateAll(this);
        });

        findViewById(R.id.add).setOnClickListener(v -> {
            AppWidgetManager manager = getSystemService(AppWidgetManager.class);
            if (manager.isRequestPinAppWidgetSupported()) {
                manager.requestPinAppWidget(new ComponentName(this, PrayerWidget.class), null, null);
            }
        });
        findViewById(R.id.open).setOnClickListener(v -> startActivity(new Intent(this, TrackerActivity.class)));
    }

    @Override
    protected void onResume() {
        super.onResume();
        draw();
        PrayerWidget.updateAll(this);
        new Thread(() -> {
            if (Store.refresh(getApplicationContext())) {
                PrayerWidget.updateAll(getApplicationContext());
                runOnUiThread(() -> { if (!isDestroyed()) draw(); });
            }
        }).start();
    }

    private void draw() {
        Texts t = Store.texts(this);
        ((TextView) findViewById(R.id.language)).setText(t.language);
        ((Button) findViewById(R.id.add)).setText(t.add);
        ((Button) findViewById(R.id.open)).setText(t.open);
        ((TextView) findViewById(R.id.hint)).setText(t.hint);
        ViewGroup preview = findViewById(R.id.preview);
        preview.removeAllViews();
        preview.addView(PrayerWidget.build(this, Store.times(this), ZonedDateTime.now(PrayerTimes.ZONE),
                getResources().getConfiguration().screenWidthDp - 32, 180).apply(this, preview));
    }
}
