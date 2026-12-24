package io.github.saaaa_suuu.besvakit;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.Paint;
import android.os.Build;
import android.os.SystemClock;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.Set;

public class PrayerWidget extends AppWidgetProvider {
    private static final int[] NAMES = {R.id.name0, R.id.name1, R.id.name2, R.id.name3, R.id.name4, R.id.name5};
    private static final int[] TIMES = {R.id.time0, R.id.time1, R.id.time2, R.id.time3, R.id.time4, R.id.time5};

    private static final int[] TICKS = {R.id.tick0, R.id.tick1, R.id.tick2, R.id.tick3, R.id.tick4, R.id.tick5};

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
        if (!PrayerNotice.on(context)) context.getSystemService(AlarmManager.class).cancel(alarm(context));
    }

    /** Draws every placed widget and the notification, and plans the next update. */
    static void updateAll(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        int[] ids = manager.getAppWidgetIds(new ComponentName(c, PrayerWidget.class));
        boolean widgets = ids != null && ids.length > 0;
        if (!widgets && !PrayerNotice.on(c)) {
            c.getSystemService(NotificationManager.class).cancelAll();
            c.getSystemService(AlarmManager.class).cancel(alarm(c));
            return;
        }
        Map<LocalDate, PrayerTimes.Day> days = Store.times(c);
        ZonedDateTime now = ZonedDateTime.now(PrayerTimes.ZONE);
        if (widgets) for (int id : ids) {
            Bundle size = manager.getAppWidgetOptions(id); // upright phone: smallest width, largest height
            int w = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            manager.updateAppWidget(id, build(c, days, now, w > 0 ? w : 250, h > 0 ? h : 110));
        }
        PrayerNotice.update(c, days, now);
        schedule(c, days, now);
    }

    static RemoteViews build(Context c, Map<LocalDate, PrayerTimes.Day> days, ZonedDateTime now, int width, int height) {
        Texts t = Store.texts(c);
        PrayerTimes.Day day = days.get(now.toLocalDate());
        PrayerTimes.Next next = PrayerTimes.next(days, now);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);

        v.setTextViewText(R.id.date, t.date(now.toLocalDate()));
        v.setTextViewText(R.id.hijri, day == null ? "" : t.hijri(day.hijri));
        v.setTextViewText(R.id.place, Store.cityName(c));

        v.setViewVisibility(R.id.next, next == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.left, next == null ? View.GONE : View.VISIBLE);
        if (next != null) {
            v.setTextViewText(R.id.next, t.names[next.index]);
            v.setChronometerCountDown(R.id.left, true);
            v.setChronometer(R.id.left, SystemClock.elapsedRealtime() + Duration.between(now, next.at).toMillis(), null, true);
        } else {
            v.setChronometer(R.id.left, SystemClock.elapsedRealtime(), null, false);
        }

        v.setViewVisibility(R.id.times, day == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.missing, day == null ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.missing, t.missing);
        if (day != null) drawTimes(c, v, t, day, next, true);

        boolean ticks = drawTicks(c, v, t, day, next, now.toLocalDate());
        fit(c, v, t, day, next, now.toLocalDate(), ticks, width, height);

        Intent open = new Intent(c, TrackerActivity.class);
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    /** The six names and times, the next one highlighted. Without our own colours the phone's text colours stay. */
    static void drawTimes(Context c, RemoteViews v, Texts t, PrayerTimes.Day day, PrayerTimes.Next next, boolean colours) {
        for (int i = 0; i < 6; i++) {
            boolean isNext = next != null && next.index == i;
            // After yatsı the highlighted sabah is tomorrow's
            String time = isNext ? next.at.toLocalTime().toString() : day.times[i].toString();
            v.setTextViewText(NAMES[i], style(t.names[i], isNext));
            v.setTextViewText(TIMES[i], style(time, isNext));
            if (colours) v.setTextColor(NAMES[i], c.getColor(isNext ? R.color.light : R.color.soft));
            if (colours || isNext) v.setTextColor(TIMES[i], c.getColor(isNext ? R.color.panel : R.color.light));
            v.setInt(TIMES[i], "setBackgroundResource", isNext ? R.drawable.next : 0);
        }
    }

    /** A tick under every prayer that was done. Returns false when this app has no records yet. */
    private static boolean drawTicks(Context c, RemoteViews v, Texts t, PrayerTimes.Day day, PrayerTimes.Next next, LocalDate today) {
        Set<String> done = Store.done(c, today);
        if (done == null || day == null) return false;
        for (int i = 0; i < 6; i++) {
            String prayer = PrayerTimes.IDS[i];
            // After yatsı the sabah shown is tomorrow's, so today's tick does not belong there
            boolean tomorrow = next != null && next.index == i && !next.at.toLocalDate().equals(today);
            boolean isDone = prayer != null && !tomorrow && done.contains(prayer);
            v.setViewVisibility(TICKS[i], prayer == null ? View.INVISIBLE : View.VISIBLE);
            v.setImageViewResource(TICKS[i], isDone ? R.drawable.done : R.drawable.open);
            v.setContentDescription(TICKS[i], t.names[i] + ": " + (isDone ? t.done : t.empty));
        }
        return true;
    }

    /** Makes the texts as large as the widget allows. All sizes are in dp. */
    private static void fit(Context c, RemoteViews v, Texts t, PrayerTimes.Day day, PrayerTimes.Next next, LocalDate today,
                            boolean ticks, int width, int height) {
        boolean low = height < 130; // a low widget has no room for the date line
        float inner = width - 34, column = (width - 18) / 6f;
        float line1 = em(t.date(today), true) + (day == null ? 0 : em(t.hijri(day.hijri), false)) + .6f;
        float line2 = Math.min(em(Store.cityName(c), false), 7) + (next == null ? 0 : em(t.names[next.index], false)) + em("00:00:00", true) + .9f;
        float date = Math.min(22, inner / Math.max(low ? 0 : line1, line2));
        float time = Math.min(21, (column - 8) / em("00:00", true));
        float widest = 0;
        for (String name : t.names) widest = Math.max(widest, em(name, true));
        float name = Math.min(17, (column - 2) / widest);

        float fixed = 14 + 2 + 7 + 16 + 9 + (ticks ? 21 : 0);
        float text = 1.35f * (date * (low ? 1 : 2) + name + time);
        float scale = Math.min(1, Math.max(0, height - fixed) / text);
        date = Math.max(10, date * scale);
        time = Math.max(10, time * scale);
        name = Math.max(9, name * scale);

        v.setViewVisibility(R.id.line1, low ? View.GONE : View.VISIBLE);
        for (int id : new int[] {R.id.date, R.id.hijri, R.id.place, R.id.next, R.id.left}) v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, date);
        for (int id : NAMES) v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, name);
        for (int id : TIMES) v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, time);

        // What is left over becomes a little air between the parts instead of empty edges
        float air = Math.max(0, Math.min(14, (height - fixed - text * scale) / 4));
        float dp = c.getResources().getDisplayMetrics().density;
        v.setViewPadding(R.id.times, Math.round(2 * dp), Math.round((8 + air) * dp), Math.round(2 * dp), Math.round((8 + air) * dp));
        v.setViewPadding(R.id.line2, Math.round(10 * dp), Math.round(2 * dp), Math.round(10 * dp), Math.round(air * dp));
    }

    /** The width of a text, for a text size of 1. */
    private static float em(String text, boolean bold) {
        Paint paint = new Paint();
        paint.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        paint.setTextSize(100);
        return paint.measureText(text) / 100;
    }

    private static CharSequence style(String text, boolean bold) {
        SpannableString s = new SpannableString(text);
        if (bold) s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return s;
    }

    /** Wakes up at the next time, or at midnight for the new date, whichever comes first. */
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
