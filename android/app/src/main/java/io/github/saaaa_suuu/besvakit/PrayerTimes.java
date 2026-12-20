package io.github.saaaa_suuu.besvakit;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The prayer times from docs/times.js or docs/times/<city>.json, and the search for the next time. No Android code here. */
final class PrayerTimes {
    /** The city whose times are built into the app. */
    static final String DEFAULT_ID = "13977", DEFAULT_NAME = "Den Haag";
    static final ZoneId ZONE = ZoneId.of("Europe/Amsterdam");

    /** The names in the tracker's records, in the order of Day.times; sunrise is not a prayer. */
    static final String[] IDS = {"sabah", null, "ogle", "ikindi", "aksam", "yatsi"};

    static final class Day {
        final String hijri;
        final LocalTime[] times; // sabah, güneş, öğle, ikindi, akşam, yatsı

        Day(String hijri, LocalTime[] six) {
            this.hijri = hijri;
            this.times = six;
        }
    }

    static final class Next {
        final int index;
        final ZonedDateTime at;

        Next(int index, ZonedDateTime at) {
            this.index = index;
            this.at = at;
        }
    }

    private static final Pattern LINE = Pattern.compile(
            "['\"](\\d{4}-\\d{2}-\\d{2})['\"]:\\s*['\"]([^|'\"]{1,40})\\|((?:[0-2]\\d:[0-5]\\d ){5}[0-2]\\d:[0-5]\\d)['\"]");

    static Map<LocalDate, Day> parse(String js) {
        Map<LocalDate, Day> days = new TreeMap<>();
        Matcher m = LINE.matcher(js);
        while (m.find()) {
            try {
                String[] parts = m.group(3).split(" ");
                LocalTime[] six = new LocalTime[6];
                for (int i = 0; i < 6; i++) six[i] = LocalTime.parse(parts[i]);
                days.put(LocalDate.parse(m.group(1)), new Day(m.group(2), six));
            } catch (RuntimeException ignored) {
                // skip a damaged line, keep the rest
            }
        }
        return days;
    }

    /** The first time after now (sunrise counts too), or null when the times are unknown. */
    static Next next(Map<LocalDate, Day> days, ZonedDateTime now) {
        LocalDate today = now.toLocalDate();
        Day day = days.get(today);
        if (day == null) return null;
        for (int i = 0; i < 6; i++) {
            ZonedDateTime at = today.atTime(day.times[i]).atZone(ZONE);
            if (at.isAfter(now)) return new Next(i, at);
        }
        Day tomorrow = days.get(today.plusDays(1));
        return tomorrow == null ? null : new Next(0, today.plusDays(1).atTime(tomorrow.times[0]).atZone(ZONE));
    }

    private PrayerTimes() {}
}
