#!/bin/bash
# The published 1.6 on a virtual phone, with the real website and the real download
APP=io.github.saaaa_suuu.besvakit
eval "$(sed -n '/^shot()/,/^tap()/p' .github/try-widget.sh)"
prop() { adb shell getprop "$1" | tr -d '\r'; }
curl -sfL -o r16.apk https://github.com/saaaa-suuu/bes-vakit/releases/download/v1.6/BesVakit.apk
adb install r16.apk; adb shell settings put global hide_error_dialogs 1; sleep 20
adb logcat -c
adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 20; shot r1-open
tap "Güncelle" box; sleep 6; shot r2-tapped
adb shell dumpsys activity activities | grep -m1 topResumed
tap "Allow from this source" source "android"; sleep 3; shot r3-allowed; adb shell input keyevent BACK
for n in 1 2 3 4 5; do sleep 3; shot "r4-back$n"; done
tap "Update|Install|UPDATE|INSTALL" confirm; sleep 12; shot r5-done
adb shell dumpsys package $APP | grep versionName
adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 12; shot r6-again
tap "Güncelle" box2; sleep 10; shot r7-second
adb shell dumpsys package $APP | grep versionName
adb logcat -d > log.txt
grep -aE "besvakit|PackageInstaller|Background activity|chromium" log.txt | grep -avE "WindowManager|gralloc" | cut -c1-260 | tail -70
exit 0
