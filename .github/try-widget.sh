#!/bin/bash
# Puts the widget on the home screen of a virtual phone, marks prayers in the tracker, and checks the ticks and the highlight
APP=io.github.saaaa_suuu.besvakit
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
shot() { adb exec-out screencap -p > "$1.png"; }
find_() { # the line of the first element whose text, description or id matches: pattern, kind, file name
  for n in 1 2 3 4; do
    adb shell rm -f /data/local/tmp/ui.xml; adb shell uiautomator dump /data/local/tmp/ui.xml > /dev/null 2>&1
    adb pull /data/local/tmp/ui.xml "ui-$3.xml" > /dev/null 2>&1 || continue
    B=$(tr '>' '\n' < "ui-$3.xml" | grep -E "(text|content-desc|resource-id)=\"($1)\"" | grep "$2" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr -c '0-9' ' ')
    [ -n "$B" ] && return 0
    # A slow virtual phone sometimes says that its own home screen hangs: choose "Wait"
    W=$(tr '>' '\n' < "ui-$3.xml" | grep 'text="Wait"' | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr -c '0-9' ' ')
    [ -n "$W" ] && (set -- $W; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)))
    sleep 2
  done
  echo "not found: $1"; return 1
}
tap() { find_ "$1" "${3:-Button}" "$2" || return 1; set -- $B; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
home() { adb shell input keyevent HOME; sleep 4; shot "$1"; }
bad=0; need() { "$@" || { echo "FAILED: $*"; shot "failed-$bad"; bad=$((bad + 1)); }; }

adb install BesVakitWidget.apk
adb root; sleep 4; adb wait-for-device
adb shell settings put global auto_time 0
adb shell date 122007302026.00
adb shell input keyevent HOME; sleep 15 # let the home screen finish starting
adb shell am start -W -n $APP/.MainActivity
sleep 8; shot app
need tap "Widget.*ekle" app; sleep 4
tap "Add automatically|Add to home screen|Add to Home screen" ask || true; sleep 3
home home
adb shell dumpsys appwidget | grep -A4 "$APP" > appwidget.txt

RECORDS='{"2026-12-20":{"sabah":"d","ogle":"d","ikindi":"m","aksam":"l"}}'
if [ "$API" -ge 34 ]; then
  # The real way: open the tracker, tap a box, then load a backup and save one
  echo "{\"app\":\"besvakit\",\"version\":1,\"data\":$RECORDS}" > test-yedek.json
  adb push test-yedek.json /sdcard/Download/test-yedek.json
  adb shell content call --uri content://media --method scan_volume --arg external_primary
  adb shell am start -W -n $APP/.MainActivity; sleep 3
  need tap "Beş Vakit.i aç" open; sleep 12; shot tracker
  need tap "Yatsı, 20 Aralık Pazar: boş" cell; sleep 2; shot tapped
  home tick-one
  adb shell dumpsys activity activities | grep -m1 topResumed
  adb shell am start -W -n $APP/.MainActivity; sleep 2; tap "Beş Vakit.i aç" open2; sleep 5
  for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 200; sleep 1; done
  need tap "Yedeği yükle" restore; sleep 5; shot files
  need tap "test-yedek.json" pick "android"; sleep 5; shot replace
  need tap "OK|Tamam" ok; sleep 3; shot restored
  # Choose another city in the menu; the widget must follow it
  for i in 1 2 3 4 5; do adb shell input swipe 540 600 540 1900 150; done; sleep 1
  need tap "Menü" menu; sleep 2
  need tap "Şehir.*" city "android"; sleep 2
  need tap "city-search" search "EditText"; sleep 1; adb shell input text leiden; sleep 2
  need tap "Leiden" leiden; sleep 4; shot city
  adb shell input keyevent BACK; sleep 1
  home city-widget # the home screen cannot be read as text: check what the widget was given
  city_saved() { adb shell cat /data/data/$APP/shared_prefs/besvakit.xml | tee city-prefs.txt | grep -q '"cityName">Leiden<' &&
    adb shell cat /data/data/$APP/files/times-13973.js | grep -q '"2026-12-20":"[^"]*|06:41 08:41 12:44 14:19 16:38 18:24"'; }
  need city_saved
  adb shell am start -W -n $APP/.MainActivity; sleep 2; tap "Beş Vakit.i aç" open3; sleep 4
  for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 200; sleep 1; done
  need tap "Yedek al" backup; sleep 5; shot saving
  need tap "SAVE|Save" save; sleep 3
  adb shell 'cat /sdcard/Download/bes-vakit-*.json' > saved.txt; need grep -q '"ikindi": "m"' saved.txt
else
  # The WebView of this old virtual phone cannot run the tracker, so only the drawing is tested here
  adb shell am force-stop $APP
  echo "$RECORDS" | sed 's/"/\&quot;/g' > records.txt
  adb push records.txt /data/local/tmp/r.txt
  adb shell "f=/data/data/$APP/shared_prefs/besvakit.xml; r=\$(cat /data/local/tmp/r.txt | sed 's/&/\\\\&/g'); sed -i \"s#</map>#<string name=\\\"records\\\">\$r</string></map>#\" \$f; cat \$f" > prefs.txt
  adb shell am start -W -n $APP/.MainActivity; sleep 3
fi
home ticks
# Tapping the widget, also a second time, opens one tracker
for n in 1 2; do adb shell input tap 400 330; sleep 6; shot "open$n"; adb shell dumpsys activity activities | grep -m1 -i "ResumedActivity" > "top$n.txt"; need grep -q TrackerActivity "top$n.txt"; adb shell input keyevent HOME; sleep 3; done
adb shell dumpsys activity activities | grep -oE "Hist .*TrackerActivity" > trackers.txt; cat trackers.txt
need test "$(grep -c Tracker trackers.txt)" = 1

# 08:40:30 in Den Haag; the sun rises at 08:41, so the highlight has to move from sunrise to öğle
adb shell date 122007402026.30
sleep 12; shot before
sleep 42; shot after
# The longest names
adb shell am start -W -n $APP/.MainActivity; sleep 3
need tap "English" english; sleep 2; home english
# After yatsı the sabah shown is tomorrow's and may not carry today's tick
adb shell date 122018302026.00; sleep 8; shot night
adb logcat -d > log.txt
if grep -A3 "FATAL EXCEPTION" log.txt | grep -q "$APP"; then echo "The app crashed"; exit 1; fi
exit $((bad > 0))
