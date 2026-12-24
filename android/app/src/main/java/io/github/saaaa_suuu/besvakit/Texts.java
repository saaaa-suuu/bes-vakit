package io.github.saaaa_suuu.besvakit;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** All texts, in the three languages of the web app. */
enum Texts {
    TR("tr", "d MMMM EEEE", new String[] {"Sabah", "Güneş", "Öğle", "İkindi", "Akşam", "Yatsı"},
            "Bu günün vakitleri henüz eklenmedi.",
            "Ana ekranda boş bir yere uzun bas, Widget'lar bölümünden Beş Vakit'i seç.",
            "İnternet yok. Beş Vakit ilk açılışta internet ister. Yeniden denemek için dokun.", "Yedek kaydedilemedi.", "kılındı", "boş",
            "Namaz vakitleri", "Telefonun ayarlarında Beş Vakit için bildirimlere izin ver.",
            "Güncelleme kurulamadı. Biraz sonra tekrar dene."),
    NL("nl", "EEEE d MMMM", new String[] {"Fajr", "Zon op", "Dhuhr", "Asr", "Maghrib", "Isha"},
            "De tijden van deze dag zijn nog niet toegevoegd.",
            "Houd een lege plek op je startscherm ingedrukt, kies Widgets en dan Beş Vakit.",
            "Geen internet. De eerste keer heeft Beş Vakit internet nodig. Tik om opnieuw te proberen.", "Back-up opslaan is mislukt.", "gebeden", "leeg",
            "Gebedstijden", "Sta meldingen van Beş Vakit toe in de instellingen van je telefoon.",
            "Bijwerken is mislukt. Probeer het later opnieuw."),
    EN("en", "EEEE d MMMM", new String[] {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"},
            "The times for this day have not been added yet.",
            "Press and hold an empty spot on your home screen, choose Widgets, then Beş Vakit.",
            "No internet. Beş Vakit needs it the first time. Tap to try again.", "Could not save the backup.", "prayed", "empty",
            "Prayer times", "Allow notifications for Beş Vakit in the settings of your phone.",
            "The update failed. Please try again later.");

    final String code, missing, hint, offline, saveFailed, done, empty, channel, notAllowed, updateFailed;
    final String[] names;
    private final DateTimeFormatter date;

    Texts(String code, String pattern, String[] names, String missing, String hint,
          String offline, String saveFailed, String done, String empty, String channel, String notAllowed, String updateFailed) {
        this.code = code;
        this.date = DateTimeFormatter.ofPattern(pattern, new Locale(code));
        this.names = names;
        this.missing = missing;
        this.hint = hint;
        this.offline = offline;
        this.saveFailed = saveFailed;
        this.done = done;
        this.empty = empty;
        this.channel = channel;
        this.notAllowed = notAllowed;
        this.updateFailed = updateFailed;
    }

    String date(LocalDate d) {
        return date.format(d);
    }

    /** The data uses Turkish Hijri month names. */
    String hijri(String turkish) {
        if (this == TR) return turkish;
        return turkish
                .replace("Muharrem", "Muharram")
                .replace("Safer", "Safar")
                .replace("Rebiulevvel", this == NL ? "Rabi al-awwal" : "Rabi al-Awwal")
                .replace("Rebiulahir", this == NL ? "Rabi al-akhir" : "Rabi al-Akhir")
                .replace("Cemaziyelevvel", this == NL ? "Jumada al-ula" : "Jumada al-Ula")
                .replace("Zilkade", this == NL ? "Dhu al-qada" : "Dhu al-Qadah")
                .replace("Zilhicce", this == NL ? "Dhu al-hijja" : "Dhu al-Hijjah")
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
