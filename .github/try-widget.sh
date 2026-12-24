#!/bin/bash
# Opens the app on a virtual phone, places the widget from the menu, marks prayers, and checks the ticks and the highlight.
# Test.apk is the app with the website of this commit; BesVakit.apk is the one that gets published.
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
# The widget lands on the second page: twice HOME is always the first page, then one swipe
page() { adb shell input keyevent HOME; sleep 2; adb shell input keyevent HOME; sleep 2; adb shell input swipe 900 1300 150 1300 200; sleep 3; }
home() { page; shot "$1"; }
bad=0; need() { "$@" || { echo "FAILED: $*"; shot "failed-$bad"; bad=$((bad + 1)); }; }

start() { adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep "$1"; }
top() { for i in 1 2 3 4 5; do adb shell input swipe 540 600 540 1900 150; done; sleep 1; }
prefs() { adb shell cat /data/data/$APP/shared_prefs/besvakit.xml | tee "prefs-$1.txt"; }

node serve.js & SERVER=$!; trap 'kill $SERVER' EXIT
adb install Test.apk
adb root; sleep 4; adb wait-for-device
adb reverse tcp:5175 tcp:5175
adb shell settings put global auto_time 0
adb shell date 122007302026.00
# The home screen of a slow virtual phone may hang while starting up: start it afresh, without its error window
adb shell settings put global hide_error_dialogs 1
adb shell am force-stop com.google.android.apps.nexuslauncher
adb shell input keyevent HOME; sleep 15 # let the home screen finish starting
start 12; shot app
need tap "Menü" menu0 "android"; sleep 2; shot menu
need tap "Ana ekrana widget ekle" add; sleep 4
tap "Add automatically|Add to home screen|Add to Home screen" ask || true; sleep 3
home home
adb shell dumpsys appwidget | grep -A4 "$APP" > appwidget.txt; need grep -q PrayerWidget appwidget.txt

RECORDS='{"2026-12-20":{"sabah":"d","ogle":"d","ikindi":"m","aksam":"l"}}'
if [ "$API" -ge 34 ]; then
  # Tap a box, then load a backup and save one
  echo "{\"app\":\"besvakit\",\"version\":1,\"data\":$RECORDS}" > test-yedek.json
  adb push test-yedek.json /sdcard/Download/test-yedek.json
  adb shell content call --uri content://media --method scan_volume --arg external_primary
  start 4
  need tap "Yatsı, 20 Aralık Pazar: boş" cell; sleep 2; shot tapped
  home tick-one
  adb shell dumpsys activity activities | grep -m1 topResumed
  start 4
  for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 200; sleep 1; done
  need tap "Yedeği yükle" restore; sleep 5; shot files
  need tap "test-yedek.json" pick "android"; sleep 5; shot replace
  need tap "OK|Tamam" ok; sleep 3; shot restored
  # Choose another city in the menu; the widget must follow it
  top
  need tap "Menü" menu "android"; sleep 2
  need tap "Şehir.*" city "android"; sleep 2
  need tap "city-search" search "EditText"; sleep 1; adb shell input text leiden; sleep 2
  need tap "Leiden" leiden; sleep 4; shot city
  adb shell input keyevent BACK; sleep 1
  home city-widget # the home screen cannot be read as text: check what the widget was given
  city_saved() { prefs city | grep -q '"cityName">Leiden<' &&
    adb shell cat /data/data/$APP/files/times-13973.js | grep -q '"2026-12-20":"[^"]*|06:41 08:41 12:44 14:19 16:38 18:24"'; }
  need city_saved
  start 4
  for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 200; sleep 1; done
  need tap "Yedek al" backup; sleep 5; shot saving
  need tap "SAVE|Save" save; sleep 3
  adb shell 'cat /sdcard/Download/bes-vakit-*.json' > saved.txt; need grep -q '"ikindi": "m"' saved.txt
else
  start 4
  for p in Sabah Öğle İkindi; do need tap "$p, 20 Aralık Pazar: boş" cell; sleep 1; done
  sleep 2; shot tapped
  prefs records > /dev/null; need grep -q "ikindi&quot;:&quot;d" prefs-records.txt
fi
home ticks
# Tapping the widget, also a second time, opens one tracker
for n in 1 2; do page; adb shell input tap 400 330; sleep 6; shot "open$n"; adb shell dumpsys activity activities | grep -m1 -i "ResumedActivity" > "top$n.txt"; need grep -q "$APP" "top$n.txt"; done; page
adb shell dumpsys activity activities | grep -E "Hist .*$APP/" > trackers.txt; cat trackers.txt
need test "$(wc -l < trackers.txt)" = 1

# The prayer times as a notification: switched on in the menu, folded and unfolded
posted() { adb shell dumpsys notification --noredact > notices.txt; grep -q "NotificationRecord.*pkg=$APP" notices.txt; }
gone() { ! posted; }
drawer() { adb shell cmd statusbar expand-notifications; sleep 3; shot "$1"; }
start 4; top
need tap "Menü" menu3 "android"; sleep 2
need tap "Vakitleri bildirimlerde göster" notice "android"; sleep 3
[ "$API" -ge 33 ] && { need tap "Allow" allow; sleep 3; }
shot notice-menu; need posted
drawer notice # the first notification is already unfolded: fold it for the other picture
adb shell input tap 980 645; sleep 2; shot notice-folded # the running countdown keeps this screen from being read as text
adb shell cmd statusbar collapse; sleep 1
adb shell input keyevent BACK; sleep 1 # close the menu

# 08:40:30 in Den Haag; the sun rises at 08:41, so the highlight has to move from sunrise to öğle
adb shell date 122007402026.30
sleep 12; shot before
sleep 42; shot after
need posted; drawer notice-after; adb shell cmd statusbar collapse; sleep 1 # the notification moves along
# The longest names
start 4; top
need tap "Menü" menu2 "android"; sleep 2
need tap "Ayarlar.*" settings "android"; sleep 2; shot settings
need tap "Dil.*" language "android"; sleep 2
need tap "English" english; sleep 2; adb shell input keyevent BACK; sleep 1; home english
language_saved() { prefs language | grep -q '"lang">en<'; }
need language_saved
# After yatsı the sabah shown is tomorrow's and may not carry today's tick
adb shell date 122018302026.00; sleep 8; shot night
# It comes back when the phone restarts, and goes away when it is switched off
adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -p $APP > /dev/null; sleep 4; need posted
start 4; top
need tap "Menu" menu4 "android"; sleep 2
need tap "Show times in notifications" notice-off "android"; sleep 3; need gone
# A newer version: the box at the top, first cancelled, then really installed from inside the app
cp Newer.apk docs/; echo '{"tag_name":"v9.9","assets":[{"name":"BesVakit.apk","browser_download_url":"http://localhost:5175/Newer.apk"}]}' > docs/latest.json
version() { adb shell dumpsys package $APP | grep -q "versionName=$1"; }
adb shell am force-stop $APP; start 8; shot update-box
box() { need find_ "New version: Beş Vakit 9.9.*" "android" box; }
# Without the permission nothing happens
need tap "Update" update; sleep 4; shot update-settings
adb shell input keyevent BACK; sleep 3; box
# With the permission the phone asks; first no, then yes
need tap "Update" update2; sleep 4
need tap "Allow from this source" source "android"; sleep 2; adb shell input keyevent BACK; sleep 9; shot update-ask
need tap "Cancel|CANCEL" cancel; sleep 3; shot update-cancelled; box; need version 1.
need tap "Update" update3; sleep 6; shot update-confirm
need tap "Update|UPDATE|Install|INSTALL" confirm; sleep 10; shot update-done
need version 9.9
start 8; shot update-after
need find_ "Fajr, Sunday 20 December: prayed" Button after-update
rm docs/Newer.apk docs/latest.json

if [ "$API" -ge 34 ]; then
  # Updating the published 1.3 keeps the records, and the app that gets published opens the real website
  adb uninstall $APP; adb shell date 122007302026.00
  curl -sfL -o old.apk https://github.com/saaaa-suuu/bes-vakit/releases/download/widget-v1.3/BesVakitWidget.apk
  adb install old.apk; start 5
  need tap "Beş Vakit.i aç" old; sleep 12
  need tap "Yatsı, 20 Aralık Pazar: boş" old-cell; sleep 3
  need adb install -r BesVakit.apk
  start 12; shot updated
  need find_ "Yatsı, 20 Aralık Pazar: kılındı" Button updated
fi
adb logcat -d > log.txt
if grep -A3 "FATAL EXCEPTION" log.txt | grep -q "$APP"; then echo "The app crashed"; exit 1; fi
exit $((bad > 0))
