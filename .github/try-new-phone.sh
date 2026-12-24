#!/bin/bash
# Android 17.2 has a new permission screen: "Always allow" or "Ask every time" (chosen beforehand).
# The update from inside the app has to work with both.
eval "$(sed -n '/^APP=/,/^page()/p' .github/try-widget.sh)"
bad=0; need() { "$@" || { echo "FAILED: $*"; shot "failed-$bad"; bad=$((bad + 1)); }; }
node serve.js & SERVER=$!; trap 'kill $SERVER' EXIT
adb reverse tcp:5175 tcp:5175; adb shell settings put global hide_error_dialogs 1
cp Newer.apk docs/; echo '{"tag_name":"v9.9","assets":[{"name":"BesVakit.apk","browser_download_url":"http://localhost:5175/Newer.apk"}]}' > docs/latest.json
version() { adb shell dumpsys package $APP | grep -q "versionName=$1"; }
for way in ask always; do
  adb uninstall $APP > /dev/null 2>&1; need adb install Test.apk; sleep 10
  adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 15; shot "$way-1-box"
  need tap "Güncelle" "$way-box"; sleep 5; shot "$way-2-permission"
  [ $way = always ] && { need tap "Always allow" "$way-allow" "android"; sleep 2; }
  adb shell input keyevent BACK; sleep 9; shot "$way-3-question"
  # The phone may first ask whether this app is allowed this time, and then whether to update
  for n in 1 2 3; do
    version 9.9 && break
    tap "Only this time|Update|Install|Allow|Allow once|Just once|Allow this time|Continue" "$way-confirm$n"; sleep 9; shot "$way-4-step$n"
  done
  need version 9.9
done
rm docs/Newer.apk docs/latest.json
adb logcat -d > log.txt
if grep -A3 "FATAL EXCEPTION" log.txt | grep -q "$APP"; then echo "The app crashed"; exit 1; fi
exit $bad
