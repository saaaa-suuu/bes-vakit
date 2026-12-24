package io.github.saaaa_suuu.besvakit;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Downloads a newer version of this app and hands it to the phone, which asks the user before installing.
 * Android only accepts a file that is signed with the same key as this app.
 */
public class Updater extends BroadcastReceiver {
    private static final String RELEASES = "https://github.com/saaaa-suuu/bes-vakit/releases/download/";
    private static final int MAX_BYTES = 50 * 1024 * 1024;
    private static boolean busy;
    static TrackerActivity screen; // the open app: it shows the question of the phone and hears when it is over

    static synchronized void start(Context app, String url) {
        boolean ours = url != null && (url.startsWith(RELEASES) || (BuildConfig.SITE.startsWith("http:") && url.startsWith(BuildConfig.SITE)));
        if (!ours || busy) return;
        busy = true;
        new Thread(() -> {
            try {
                install(app, download(url));
            } catch (IOException | RuntimeException e) {
                failed(app, e.getMessage());
            } finally {
                busy = false;
            }
        }).start();
    }

    private static byte[] download(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);
        try (InputStream in = connection.getInputStream()) {
            if (connection.getResponseCode() != 200) throw new IOException("no file");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            for (int n; (n = in.read(buffer)) > 0; ) {
                out.write(buffer, 0, n);
                if (out.size() > MAX_BYTES) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            connection.disconnect();
        }
    }

    private static void install(Context app, byte[] apk) throws IOException {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName()); // only this app, nothing else
        params.setSize(apk.length);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (OutputStream out = session.openWrite("app", 0, apk.length)) {
                out.write(apk);
                session.fsync(out);
            }
            // The phone fills in the result, so this intent has to be changeable
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(app, id, new Intent(app, Updater.class), flags).getIntentSender());
        }
    }

    @Override
    @SuppressWarnings("deprecation") // the newer way to read the question needs Android 13
    public void onReceive(Context c, Intent result) {
        int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent question = result.getParcelableExtra(Intent.EXTRA_INTENT);
            if (question == null) return;
            if (screen != null) screen.startActivity(question);
            else c.startActivity(question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) { // the user said no
            if (screen != null) screen.updateOver();
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            failed(c, result.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
    }

    private static void failed(Context c, String reason) {
        new Handler(Looper.getMainLooper()).post(() -> {
            Toast.makeText(c, Store.texts(c).updateFailed + (reason == null ? "" : "\n" + reason), Toast.LENGTH_LONG).show();
            if (screen != null) screen.updateOver();
        });
    }
}
