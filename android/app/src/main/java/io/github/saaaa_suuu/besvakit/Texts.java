package io.github.saaaa_suuu.besvakit;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** All texts, in the three languages of the web app. */
enum Texts {
    TR("tr", "d MMMM EEEE", new String[] {"Sabah", "Güneş", "Öğle", "İkindi", "Akşam", "Yatsı"},
            "Bu günün vakitleri henüz eklenmedi.", "Widget dili", "Widget'ı ana ekrana ekle", "Beş Vakit'i aç",
            "Düğme çalışmazsa: ana ekranda boş bir yere uzun bas, Widget'lar bölümünden Beş Vakit Widget'ı seç.",
            "İnternet yok. Beş Vakit ilk açılışta internet ister. Yeniden denemek için dokun.", "Yedek kaydedilemedi.", "kılındı", "boş"),
    NL("nl", "EEEE d MMMM", new String[] {"Fajr", "Zon op", "Dhuhr", "Asr", "Maghrib", "Isha"},
            "De tijden van deze dag zijn nog niet toegevoegd.", "Taal van de widget", "Widget op startscherm zetten", "Beş Vakit openen",
            "Werkt de knop niet? Houd een lege plek op je startscherm ingedrukt, kies Widgets en dan Beş Vakit Widget.",
            "Geen internet. De eerste keer heeft Beş Vakit internet nodig. Tik om opnieuw te proberen.", "Back-up opslaan is mislukt.", "gebeden", "leeg"),
    EN("en", "EEEE d MMMM", new String[] {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"},
            "The times for this day have not been added yet.", "Widget language", "Add widget to home screen", "Open Beş Vakit",
            "If the button does not work: press and hold an empty spot on your home screen, choose Widgets, then Beş Vakit Widget.",
            "No internet. Beş Vakit needs it the first time. Tap to try again.", "Could not save the backup.", "prayed", "empty");

    final String code, missing, language, add, open, hint, offline, saveFailed, done, empty;
    final String[] names;
    private final DateTimeFormatter date;

    Texts(String code, String pattern, String[] names, String missing, String language, String add, String open, String hint,
          String offline, String saveFailed, String done, String empty) {
        this.code = code;
        this.date = DateTimeFormatter.ofPattern(pattern, new Locale(code));
        this.names = names;
        this.missing = missing;
        this.language = language;
        this.add = add;
        this.open = open;
        this.hint = hint;
        this.offline = offline;
        this.saveFailed = saveFailed;
        this.done = done;
        this.empty = empty;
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
