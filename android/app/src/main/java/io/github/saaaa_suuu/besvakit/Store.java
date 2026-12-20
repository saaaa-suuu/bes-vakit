package io.github.saaaa_suuu.besvakit;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import org.json.JSONException;
import org.json.JSONObject;

/** Language choice, and the times: built in, plus a newer copy from the website when there is one. */
final class Store {
    static final String SITE = "https://saaaa-suuu.github.io/bes-vakit/";
    private static final long HALF_DAY = 12 * 60 * 60 * 1000L;
    private static final int MAX_BYTES = 1024 * 1024;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("besvakit", Context.MODE_PRIVATE);
    }

    static Texts texts(Context c) {
        return Texts.of(prefs(c).getString("lang", "tr"));
    }

    static Map<LocalDate, PrayerTimes.Day> times(Context c) {
        String builtIn = "", newer = "";
        try (InputStream in = c.getAssets().open("times.js")) {
            builtIn = read(in);
        } catch (IOException ignored) { /* the newer copy may still work */ }
        File file = file(c);
        if (file.exists()) {
            try {
                newer = new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8);
            } catch (IOException ignored) { /* use the built-in times */ }
        }
        Map<LocalDate, PrayerTimes.Day> days = PrayerTimes.parse(builtIn);
        days.putAll(PrayerTimes.parse(newer));
        return days;
    }

    /** Keeps a copy of the tracker's records for the widget. Returns true when something changed. */
    static boolean saveRecords(Context c, String json) {
        if (json == null || json.length() > MAX_BYTES || json.equals(prefs(c).getString("records", null))) return false;
        try {
            new JSONObject(json);
        } catch (JSONException e) {
            return false;
        }
        prefs(c).edit().putString("records", json).apply();
        return true;
    }

    /** The prayers done on this day (on time or made up), or null when the tracker was never opened in this app. */
    static Set<String> done(Context c, LocalDate date) {
        String json = prefs(c).getString("records", null);
        if (json == null) return null;
        Set<String> done = new HashSet<>();
        try {
            JSONObject day = new JSONObject(json).optJSONObject(date.toString());
            if (day == null) return done;
            for (String prayer : PrayerTimes.IDS) {
                String state = prayer == null ? "" : day.optString(prayer);
                if (state.equals("d") || state.equals("m")) done.add(prayer);
            }
        } catch (JSONException ignored) { /* show no ticks */ }
        return done;
    }

    static boolean shouldRefresh(Context c) {
        long age = System.currentTimeMillis() - prefs(c).getLong("checked", 0);
        return age < 0 || age > HALF_DAY;
    }

    /** Call this outside the main thread. Returns true when the times were saved. */
    static synchronized boolean refresh(Context c) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(SITE + "times.js").openConnection();
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(4000);
            if (connection.getResponseCode() != 200) return false;
            String text;
            try (InputStream in = connection.getInputStream()) {
                text = read(in);
            }
            if (PrayerTimes.parse(text).isEmpty()) return false;
            File temp = new File(c.getFilesDir(), "times.tmp");
            Files.write(temp.toPath(), text.getBytes(StandardCharsets.UTF_8));
            if (!temp.renameTo(file(c))) return false;
            prefs(c).edit().putLong("checked", System.currentTimeMillis()).apply();
            return true;
        } catch (IOException e) {
            return false; // offline: try again at the next update
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static File file(Context c) {
        return new File(c.getFilesDir(), "times.js");
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int n; (n = in.read(buffer)) > 0; ) {
            out.write(buffer, 0, n);
            if (out.size() > MAX_BYTES) throw new IOException("too large");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private Store() {}
}
