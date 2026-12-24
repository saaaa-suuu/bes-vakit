package io.github.saaaa_suuu.besvakit;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.widget.RemoteViews;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Map;

/** The widget as a notification that stays in place: the six times when folded, the whole widget when unfolded. */
final class PrayerNotice {
    private static final String CHANNEL = "times";
    private static final int ID = 1;

    /** Chosen in the menu, and allowed by the phone. */
    static boolean on(Context c) {
        return Store.prefs(c).getBoolean("notice", false) && allowed(c);
    }

    static boolean allowed(Context c) {
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
    }

    static void set(Context c, boolean on) {
        Store.prefs(c).edit().putBoolean("notice", on).apply();
        PrayerWidget.updateAll(c);
    }

    static void update(Context c, Map<LocalDate, PrayerTimes.Day> days, ZonedDateTime now) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (!on(c)) {
            manager.cancel(ID);
            return;
        }
        Texts t = Store.texts(c);
        // Default importance keeps it above the silent notifications; it makes no sound and does not vibrate
        NotificationChannel channel = new NotificationChannel(CHANNEL, t.channel, NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);

        PrayerTimes.Day day = days.get(now.toLocalDate());
        PrayerTimes.Next next = PrayerTimes.next(days, now);
        Notification.Builder b = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.notice)
                .setColor(c.getColor(R.color.panel_in))
                .setContentTitle(next == null ? t.missing : t.names[next.index] + " " + next.at.toLocalTime())
                .setContentText(Store.cityName(c))
                .setCategory(Notification.CATEGORY_STATUS)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(next != null)
                .setContentIntent(PendingIntent.getActivity(c, 1, new Intent(c, TrackerActivity.class),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        if (next != null) b.setWhen(next.at.toInstant().toEpochMilli()).setUsesChronometer(true).setChronometerCountDown(true);
        if (day != null) {
            RemoteViews folded = new RemoteViews(c.getPackageName(), R.layout.notice);
            PrayerWidget.drawTimes(c, folded, t, day, next, false);
            // What the phone keeps free beside a notification; from Android 12 also the space under the icon
            int width = c.getResources().getConfiguration().screenWidthDp - (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? 104 : 40);
            b.setStyle(new Notification.DecoratedCustomViewStyle())
                    .setCustomContentView(folded)
                    .setCustomBigContentView(PrayerWidget.build(c, days, now, Math.min(width, 420), 170));
        }
        manager.notify(ID, b.build());
    }

    private PrayerNotice() {}
}
