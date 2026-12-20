package io.github.saaaa_suuu.besvakit;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.view.View;
import android.widget.RemoteViews;

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Map;

public class PrayerWidget extends AppWidgetProvider {
    private static final int[] NAMES = {R.id.name0, R.id.name1, R.id.name2, R.id.name3, R.id.name4};
    private static final int[] TIMES = {R.id.time0, R.id.time1, R.id.time2, R.id.time3, R.id.time4};

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (AppWidgetManager.ACTION_APPWIDGET_DELETED.equals(action) || AppWidgetManager.ACTION_APPWIDGET_DISABLED.equals(action)) return;

        updateAll(context);
        if (!Store.shouldRefresh(context)) return;
        PendingResult pending = goAsync();
        Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                if (Store.refresh(app)) updateAll(app);
            } finally {
                pending.finish();
            }
        }).start();
    }

    @Override
    public void onDisabled(Context context) {
        context.getSystemService(AlarmManager.class).cancel(alarm(context));
    }

    /** Draws every placed widget and plans the next update. */
    static void updateAll(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        int[] ids = manager.getAppWidgetIds(new ComponentName(c, PrayerWidget.class));
        if (ids == null || ids.length == 0) return;
        Map<LocalDate, PrayerTimes.Day> days = Store.times(c);
        ZonedDateTime now = ZonedDateTime.now(PrayerTimes.ZONE);
        manager.updateAppWidget(ids, build(c, days, now));
        schedule(c, days, now);
    }

    static RemoteViews build(Context c, Map<LocalDate, PrayerTimes.Day> days, ZonedDateTime now) {
        Texts t = Store.texts(c);
        PrayerTimes.Day day = days.get(now.toLocalDate());
        PrayerTimes.Next next = PrayerTimes.next(days, now);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);

        v.setTextViewText(R.id.date, t.date(now.toLocalDate()));
        v.setTextViewText(R.id.hijri, day == null ? "" : t.hijri(day.hijri));
        v.setTextViewText(R.id.place, day == null ? PrayerTimes.CITY : PrayerTimes.CITY + ", " + t.sunrise + " " + day.sunrise);

        v.setViewVisibility(R.id.next, next == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.left, next == null ? View.GONE : View.VISIBLE);
        if (next != null) {
            v.setTextViewText(R.id.next, t.prayers[next.prayer]);
            v.setChronometerCountDown(R.id.left, true);
            v.setChronometer(R.id.left, SystemClock.elapsedRealtime() + Duration.between(now, next.at).toMillis(), null, true);
        } else {
            v.setChronometer(R.id.left, SystemClock.elapsedRealtime(), null, false);
        }

        v.setViewVisibility(R.id.times, day == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.missing, day == null ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.missing, t.missing);
        if (day != null) {
            for (int i = 0; i < 5; i++) {
                boolean isNext = next != null && next.prayer == i;
                // After yatsı the highlighted sabah is tomorrow's
                String time = isNext ? next.at.toLocalTime().toString() : day.prayers[i].toString();
                v.setTextViewText(NAMES[i], style(t.prayers[i], isNext));
                v.setTextViewText(TIMES[i], style(time, isNext));
                v.setTextColor(NAMES[i], c.getColor(isNext ? R.color.light : R.color.soft));
                v.setTextColor(TIMES[i], c.getColor(isNext ? R.color.panel : R.color.light));
                v.setInt(TIMES[i], "setBackgroundResource", isNext ? R.drawable.next : 0);
            }
        }

        // If the web app is installed on the phone, Android opens it there; otherwise in the browser
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(Store.SITE));
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static CharSequence style(String text, boolean bold) {
        SpannableString s = new SpannableString(text);
        if (bold) s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return s;
    }

    /** Wakes up at the next prayer, or at midnight for the new date, whichever comes first. */
    private static void schedule(Context c, Map<LocalDate, PrayerTimes.Day> days, ZonedDateTime now) {
        ZonedDateTime at = now.toLocalDate().plusDays(1).atStartOfDay(PrayerTimes.ZONE);
        PrayerTimes.Next next = PrayerTimes.next(days, now);
        if (next != null && next.at.isBefore(at)) at = next.at;
        long millis = at.toInstant().toEpochMilli() + 200;
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis, alarm(c));
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis, alarm(c));
        }
    }

    private static PendingIntent alarm(Context c) {
        Intent i = new Intent(c, PrayerWidget.class).setAction("io.github.saaaa_suuu.besvakit.TICK");
        return PendingIntent.getBroadcast(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
