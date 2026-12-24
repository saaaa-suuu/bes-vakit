#!/bin/bash
# Why does the update box not appear on Android 16? Same published app, looking at each step
APP=io.github.saaaa_suuu.besvakit
API=https://api.github.com/repos/saaaa-suuu/bes-vakit/releases/latest
eval "$(sed -n '/^shot()/,/^tap()/p' .github/try-widget.sh)"
curl -sfL -o r16.apk https://github.com/saaaa-suuu/bes-vakit/releases/download/v1.6/BesVakit.apk
echo "== runner"; curl -s -D - -o /dev/null $API | grep -iE "^HTTP|ratelimit-(rem|lim)|access-control-allow-origin"
echo "== phone"; adb shell "curl -s -D - -o /dev/null $API" | grep -iE "^HTTP|ratelimit-rem|not found"
adb shell dumpsys webviewupdate | grep -i "current webview"
adb install r16.apk; sleep 15; adb logcat -c
for n in 1 2 3; do
  adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 20; shot d$n-open
  echo "== start $n"; adb shell uiautomator dump /sdcard/u.xml > /dev/null; adb shell cat /sdcard/u.xml | grep -oE 'text="[^"]*(Yeni|1\.7|1\.6|Güncelle)[^"]*"'
done
adb shell input tap 75 200; sleep 2; shot d4-menu; tap "Ayarlar.*" set android; sleep 2; shot d5-settings
adb shell "curl -s -D - -o /dev/null $API" | grep -iE "^HTTP|ratelimit-rem"
adb logcat -d > log.txt; exit 0
