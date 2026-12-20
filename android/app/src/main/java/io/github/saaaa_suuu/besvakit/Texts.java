package io.github.saaaa_suuu.besvakit;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** All texts, in the three languages of the web app. */
enum Texts {
    TR("tr", "d MMMM EEEE", new String[] {"Sabah", "Öğle", "İkindi", "Akşam", "Yatsı"}, "Güneş",
            "Bu günün vakitleri henüz eklenmedi.", "Widget dili", "Widget'ı ana ekrana ekle", "Beş Vakit'i aç",
            "Düğme çalışmazsa: ana ekranda boş bir yere uzun bas, Widget'lar bölümünden Beş Vakit Widget'ı seç."),
    NL("nl", "EEEE d MMMM", new String[] {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"}, "Zon op",
            "De tijden van deze dag zijn nog niet toegevoegd.", "Taal van de widget", "Widget op startscherm zetten", "Beş Vakit openen",
            "Werkt de knop niet? Houd een lege plek op je startscherm ingedrukt, kies Widgets en dan Beş Vakit Widget."),
    EN("en", "EEEE d MMMM", new String[] {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"}, "Sunrise",
            "The times for this day have not been added yet.", "Widget language", "Add widget to home screen", "Open Beş Vakit",
            "If the button does not work: press and hold an empty spot on your home screen, choose Widgets, then Beş Vakit Widget.");

    final String code, sunrise, missing, language, add, open, hint;
    final String[] prayers;
    private final DateTimeFormatter date;

    Texts(String code, String pattern, String[] prayers, String sunrise, String missing, String language, String add, String open, String hint) {
        this.code = code;
        this.date = DateTimeFormatter.ofPattern(pattern, new Locale(code));
        this.prayers = prayers;
        this.sunrise = sunrise;
        this.missing = missing;
        this.language = language;
        this.add = add;
        this.open = open;
        this.hint = hint;
    }

    String date(LocalDate d) {
        return date.format(d);
    }

    /** The data uses Turkish Hijri month names. */
    String hijri(String turkish) {
        if (this == TR) return turkish;
        return turkish
                .replace("Cemaziyelahir", this == NL ? "Jumada al-akhira" : "Jumada al-Akhirah")
                .replace("Recep", "Rajab")
                .replace("Şaban", "Shaban")
                .replace("Ramazan", "Ramadan")
                .replace("Şevval", "Shawwal");
    }

    static Texts of(String code) {
        for (Texts t : values()) if (t.code.equals(code)) return t;
        return TR;
    }
}
